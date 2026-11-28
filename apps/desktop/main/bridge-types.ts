/** Contrato do IPC bridge exposto em `window.myrooms` pelo preload. */
export interface CaptureSource {
  id: string;
  name: string;
  displayId: string;
  thumbnailDataUrl: string;
  appIconDataUrl: string | null;
}

export interface GetSourcesOptions {
  types: Array<'screen' | 'window'>;
  thumbnailSize?: { width: number; height: number };
}

export interface MyroomsBridge {
  readonly platform: string;
  media: {
    /** Lista telas/janelas via `desktopCapturer.getSources` (processo main). */
    getSources(options: GetSourcesOptions): Promise<CaptureSource[]>;
    /**
     * Define a fonte usada pelo próximo `navigator.mediaDevices.getDisplayMedia()`.
     * `withSystemAudio` captura o áudio do sistema (loopback) quando suportado.
     */
    selectSource(sourceId: string, withSystemAudio: boolean): Promise<void>;
  };
}

export const IPC = {
  getSources: 'media:get-sources',
  selectSource: 'media:select-source',
} as const;
