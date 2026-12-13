import type { CallStatus } from '@myrooms/client-core';

/** O que o serviço protege em segundo plano. */
export interface ServiceMedia {
  microphone: boolean;
  camera: boolean;
}

/** O serviço em primeiro plano do Android (notificação `em chamada` com `[sair]`), atrás de uma porta. */
export interface CallServicePort {
  /** Liga (ou atualiza) o serviço com os tipos de mídia em uso; repetir com outros tipos os troca. */
  start(media: ServiceMedia): Promise<void>;
  stop(): Promise<void>;
  /** O toque em `[sair]` da notificação. Devolve quem solta a escuta. */
  onLeave(callback: () => void): () => void;
}

/** O pedaço do `createCallStore` de que a ligação precisa. */
interface CallStoreLike {
  getState(): { status: CallStatus; microphone: boolean; camera: boolean; leave(): Promise<void> };
  subscribe(listener: () => void): () => void;
}

const IN_CALL: readonly CallStatus[] = ['connecting', 'connected', 'reconnecting'];

/**
 * Mantém o serviço em primeiro plano de pé enquanto há chamada **e** microfone ou câmera ligados,
 * e o para quando um dos dois acaba (item 72). Os tipos de mídia do serviço acompanham o que está ligado.
 * Falha ao ligar ou parar o serviço nunca derruba a chamada. Devolve a função que desfaz tudo
 * (e para o serviço).
 */
export function bindCallService(store: CallStoreLike, service: CallServicePort): () => void {
  /** `microfone/câmera` do que está de pé, ou `null` com o serviço parado. */
  let running: string | null = null;

  const sync = () => {
    const { status, microphone, camera } = store.getState();
    const wanted = IN_CALL.includes(status) && (microphone || camera);
    const key = wanted ? `${microphone}/${camera}` : null;
    if (key === running) {
      return;
    }
    running = key;
    void (wanted ? service.start({ microphone, camera }) : service.stop()).catch(() => undefined);
  };

  const offLeave = service.onLeave(() => {
    void store.getState().leave();
  });
  const offStore = store.subscribe(sync);
  sync();

  return () => {
    offStore();
    offLeave();
    if (running !== null) {
      running = null;
      void service.stop().catch(() => undefined);
    }
  };
}
