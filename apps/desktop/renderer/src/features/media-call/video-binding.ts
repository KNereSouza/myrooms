/** O que o vídeo precisa de uma faixa: ligar e desligar de um `<video>`. */
export interface BindableTrack {
  attach(element: HTMLVideoElement): unknown;
  detach(element: HTMLVideoElement): unknown;
}

/** De onde vem a faixa de um quadro, e como saber que ela mudou (chegou, trocou, sumiu). */
export interface VideoSource {
  find(): BindableTrack | undefined;
  /** Avisa a cada mudança; devolve quem para de ouvir. */
  onChange(listener: () => void): () => void;
}

/**
 * Mantém um `<video>` ligado à faixa certa **mesmo que ela chegue depois**: a faixa de câmera ou de
 * tela só existe para quem recebe depois da inscrição, que acontece bem depois do quadro aparecer.
 * Devolve quem solta tudo.
 */
export function bindVideo(element: HTMLVideoElement, source: VideoSource): () => void {
  let current: BindableTrack | undefined;
  const sync = () => {
    const next = source.find();
    if (next === current) {
      return;
    }
    current?.detach(element);
    next?.attach(element);
    current = next;
  };
  sync();
  const stop = source.onChange(sync);
  return () => {
    stop();
    current?.detach(element);
    current = undefined;
  };
}
