export interface AutoHide {
  /** Um toque na tela: mostra (se estava escondido) e reinicia a contagem. */
  poke(): void;
  /** Esconde na hora e cancela a contagem. */
  hide(): void;
  visible(): boolean;
  /** Cancela o tempo pendente (ao sair da tela). */
  dispose(): void;
}

/**
 * Controles que aparecem com um toque e somem sozinhos depois de `ms` sem toque (spec `chamadas.md`,
 * item 87). Começa escondido; `onChange` só avisa quando a visibilidade muda.
 */
export function createAutoHide(ms: number, onChange: (visible: boolean) => void): AutoHide {
  let shown = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  const set = (next: boolean) => {
    if (shown !== next) {
      shown = next;
      onChange(next);
    }
  };
  const hide = () => {
    clear();
    set(false);
  };
  return {
    poke() {
      clear();
      set(true);
      timer = setTimeout(hide, ms);
    },
    hide,
    visible: () => shown,
    dispose: clear,
  };
}
