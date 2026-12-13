import { desktopCapturer, ipcMain, session } from 'electron';
import { z } from 'zod';
import { type CaptureSource, IPC } from '../bridge-types';
import { assertTrustedSender } from '../security/security';
import { createScreenSelection, grantFor } from './display-media';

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

const selection = createScreenSelection();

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
    selection.select(sourceId, withSystemAudio);
  });

  // Integra getDisplayMedia() do renderer (usado pelo livekit-client) com a fonte escolhida.
  session.defaultSession.setDisplayMediaRequestHandler(async (_request, callback) => {
    const choice = selection.take();
    if (!choice) {
      callback({});
      return;
    }
    const sources = await desktopCapturer.getSources({ types: ['screen', 'window'] });
    callback(grantFor(choice, sources, process.platform) ?? {});
  });
}
