import type { SettablePresence } from '@myrooms/shared-types';
import type { AutoAway } from '../account/preferences';

const MINUTE = 60_000;

export interface IdlePresenceOptions {
  /** Minutos sem atividade até ficar ausente; `desligado` não faz nada. */
  minutes: AutoAway;
  /** O que a pessoa escolheu à mão (`online` ou `ausente`). */
  choice: () => SettablePresence;
  /** Aplica a presença (no app: `realtime.setPresence`). */
  apply: (status: SettablePresence) => void;
}

/**
 * Ausente automático. Sem atividade por N minutos, vai a `away` **somente se** a escolha da pessoa
 * é `online`; quando ela volta, volta a `online`. Quem marcou `ausente` à mão nunca é alterado, e
 * escolher à mão durante o ausente automático encerra o automático (`choiceChanged`).
 */
export function createIdlePresence(opts: IdlePresenceOptions) {
  let minutes: AutoAway = opts.minutes;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  /** Estamos `away` por inatividade (e não por escolha). */
  let automatic = false;

  const clear = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const arm = () => {
    clear();
    if (!running || minutes === 'desligado') {
      return;
    }
    timer = setTimeout(() => {
      timer = null;
      if (opts.choice() === 'online') {
        automatic = true;
        opts.apply('away');
      }
    }, minutes * MINUTE);
  };

  return {
    start() {
      running = true;
      arm();
    },
    stop() {
      running = false;
      clear();
    },
    /** Teclado, mouse ou app em primeiro plano. */
    activity() {
      if (automatic) {
        automatic = false;
        if (opts.choice() === 'online') {
          opts.apply('online');
        }
      }
      arm();
    },
    /** A pessoa escolheu online/ausente à mão: o automático deixa de valer. */
    choiceChanged() {
      automatic = false;
      arm();
    },
    setMinutes(next: AutoAway) {
      minutes = next;
      arm();
    },
  };
}
