/** Como terminou um pedido de mídia (microfone, câmera): `denied` = a pessoa ou o sistema negou. */
export type MediaOutcome = 'ok' | 'denied' | 'error';

/**
 * `cancelled` = a pessoa fechou o seletor de tela; não é erro. As duas últimas são compartilhamento
 * que **começou** só com vídeo: `ok-without-system-audio` (o aparelho não captura o áudio do
 * sistema) e `ok-audio-unconfirmed` (não deu para separar a voz da chamada; falha fechada).
 */
export type ScreenOutcome =
  | MediaOutcome
  | 'cancelled'
  | 'ok-without-system-audio'
  | 'ok-audio-unconfirmed';

/** Um participante como o transporte o vê (a pessoa que eu sou também aparece na lista). */
export interface TransportParticipant {
  id: string;
  microphone: boolean;
  camera: boolean;
  screen: boolean;
  speaking: boolean;
  /** A mídia dele não decifra com a chave que temos: sem imagem nem som. */
  keyless: boolean;
}

export type TransportEvent =
  | { type: 'participants'; participants: TransportParticipant[] }
  | { type: 'reconnecting' }
  | { type: 'reconnected' }
  /** `duplicate`: a mesma pessoa entrou em outro aparelho; `lost`: a conexão acabou de vez. */
  | { type: 'disconnected'; reason: 'duplicate' | 'lost' }
  /** O sistema (ou o botão da barra) parou o compartilhamento de tela. */
  | { type: 'screen-ended' };

/**
 * A mídia da chamada, atrás de uma porta: o LiveKit de verdade vive nos adaptadores do desktop e do
 * celular; a regra toda (`createCallStore`) se testa sem WebRTC. Nunca lança: falha vira `false` ou
 * um resultado.
 */
export interface CallTransport {
  /** Este aparelho consegue compartilhar a tela. */
  readonly screenSupported: boolean;
  /** Liga o E2EE com a chave da chamada **antes** de conectar. `false` = não deu para ligar. */
  enableE2ee(key: Uint8Array): Promise<boolean>;
  /** Conecta à sala. `false` = não conectou. */
  connect(target: { url: string; token: string }): Promise<boolean>;
  setMicrophone(on: boolean): Promise<MediaOutcome>;
  setCamera(on: boolean): Promise<MediaOutcome>;
  startScreen(): Promise<ScreenOutcome>;
  stopScreen(): Promise<void>;
  /** Sai da sala e para microfone, câmera e tela. */
  disconnect(): Promise<void>;
  subscribe(listener: (event: TransportEvent) => void): () => void;
}
