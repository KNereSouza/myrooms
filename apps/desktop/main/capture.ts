import { desktopCapturer, ipcMain, session } from 'electron';
import { z } from 'zod';
import { type CaptureSource, IPC } from './bridge-types';
import { assertTrustedSender } from './security';

const getSourcesSchema = z.object({
  types: z.array(z.enum(['screen', 'window'])).min(1),
  thumbnailSize: z
    .object({
      width: z.number().int().min(16).max(1920),
      height: z.number().int().min(16).max(1080),
    })
    .optional(),
});

const selectSourceSchema = z.tuple([z.string().min(1).max(256), z.boolean()]);

let selected: { sourceId: string; withSystemAudio: boolean } | null = null;

/** Registra o IPC de captura de tela e liga `getDisplayMedia()` à fonte escolhida pelo usuário. */
export function registerCaptureIpc(): void {
  ipcMain.handle(IPC.getSources, async (event, raw: unknown) => {
    assertTrustedSender(event);
    const options = getSourcesSchema.parse(raw);
    const sources = await desktopCapturer.getSources({
      types: options.types,
      thumbnailSize: options.thumbnailSize ?? { width: 320, height: 180 },
      fetchWindowIcons: true,
    });
    return sources.map<CaptureSource>((s) => ({
      id: s.id,
      name: s.name,
      displayId: s.display_id,
      thumbnailDataUrl: s.thumbnail.toDataURL(),
      appIconDataUrl: s.appIcon?.toDataURL() ?? null,
    }));
  });

  ipcMain.handle(IPC.selectSource, (event, ...args: unknown[]) => {
    assertTrustedSender(event);
    const [sourceId, withSystemAudio] = selectSourceSchema.parse(args);
    selected = { sourceId, withSystemAudio };
  });

  // Integra getDisplayMedia() do renderer (usado pelo livekit-client) com a fonte escolhida.
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    if (!selected) {
      callback({});
      return;
    }
    const { sourceId, withSystemAudio } = selected;
    selected = null;
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
    const source = sources.find((s) => s.id === sourceId);
    if (!source) {
      callback({});
      return;
    }
    callback(withSystemAudio ? { video: source, audio: 'loopback' } : { video: source });
  });
}
