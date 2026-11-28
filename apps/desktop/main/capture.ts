import { desktopCapturer, ipcMain, session } from 'electron';
import { type CaptureSource, type GetSourcesOptions, IPC } from './bridge-types';

let selected: { sourceId: string; withSystemAudio: boolean } | null = null;

export function registerCaptureIpc(): void {
  ipcMain.handle(IPC.getSources, async (_event, options: GetSourcesOptions) => {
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

  ipcMain.handle(IPC.selectSource, (_event, sourceId: string, withSystemAudio: boolean) => {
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
