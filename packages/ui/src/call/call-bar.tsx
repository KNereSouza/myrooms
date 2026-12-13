import { Button } from '../button/button';

export type CallBarStatus = 'connecting' | 'connected' | 'reconnecting' | 'ended';

export interface CallBarProps {
  status: CallBarStatus;
  /** Texto fixo do estado: "reconectando..." ou o motivo do fim da chamada. */
  message?: string | null | undefined;
  /** Aviso passageiro (permissão negada, outra chamada em curso). */
  notice?: string | null | undefined;
  microphone: boolean;
  camera: boolean;
  screen: boolean;
  /** `false` esconde `[tela]` (o iOS não compartilha tela na v0.1). */
  screenSupported?: boolean | undefined;
  /** No fim da chamada: mostra `[entrar de novo]`. */
  canRejoin?: boolean | undefined;
  onMicrophone: () => void;
  onCamera: () => void;
  onScreen: () => void;
  onLeave: () => void;
  onRejoin: () => void;
}

const STATUS_LINE: Record<Exclude<CallBarStatus, 'ended'>, string> = {
  connecting: '> conectando...',
  connected: '> em chamada',
  reconnecting: '> reconectando...',
};

interface MediaControlsProps
  extends Pick<
    CallBarProps,
    'microphone' | 'camera' | 'screen' | 'onMicrophone' | 'onCamera' | 'onScreen'
  > {
  screenSupported: boolean;
  /** Reconectando: os botões ficam desligados até a conexão voltar. */
  frozen: boolean;
}

function MediaControls(p: MediaControlsProps) {
  return (
    <>
      <Button size="sm" aria-pressed={p.microphone} disabled={p.frozen} onClick={p.onMicrophone}>
        {p.microphone ? 'microfone ligado' : 'microfone desligado'}
      </Button>
      <Button size="sm" aria-pressed={p.camera} disabled={p.frozen} onClick={p.onCamera}>
        {p.camera ? 'câmera ligada' : 'câmera desligada'}
      </Button>
      {p.screenSupported ? (
        <Button size="sm" aria-pressed={p.screen} disabled={p.frozen} onClick={p.onScreen}>
          {p.screen ? 'tela compartilhando' : 'tela desligada'}
        </Button>
      ) : null}
    </>
  );
}

/**
 * Barra da chamada: o estado em **texto** (`> em chamada`, `[microfone ligado]`), nunca só cor. O
 * texto de estado fica numa região `aria-live` para leitores de tela. Sem compartilhar tela quando o
 * aparelho não suporta.
 */
export function CallBar({
  status,
  message,
  notice,
  microphone,
  camera,
  screen,
  screenSupported = true,
  canRejoin = false,
  onMicrophone,
  onCamera,
  onScreen,
  onLeave,
  onRejoin,
}: CallBarProps) {
  const ended = status === 'ended';
  const controls = status === 'connected' || status === 'reconnecting';
  return (
    <section aria-label="chamada" className="flex flex-col gap-2 border border-border px-3 py-2">
      <div role="status" aria-live="polite" className="flex flex-col gap-1 text-sm">
        <p className="m-0">
          {ended ? (message ?? '> a chamada acabou.') : (message ?? STATUS_LINE[status])}
        </p>
        {notice ? <p className="m-0 text-xs text-muted">{notice}</p> : null}
      </div>
      <div className="flex flex-wrap gap-2">
        {controls ? (
          <MediaControls
            microphone={microphone}
            camera={camera}
            screen={screen}
            screenSupported={screenSupported}
            frozen={status === 'reconnecting'}
            onMicrophone={onMicrophone}
            onCamera={onCamera}
            onScreen={onScreen}
          />
        ) : null}
        {ended ? null : (
          <Button size="sm" tone="danger" onClick={onLeave}>
            sair
          </Button>
        )}
        {ended && canRejoin ? (
          <Button size="sm" onClick={onRejoin}>
            entrar de novo
          </Button>
        ) : null}
      </div>
    </section>
  );
}
