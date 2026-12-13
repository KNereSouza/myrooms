import type { CallIconName } from '@myrooms/design-tokens';
import { Button } from '../button/button';
import { cx } from '../lib/cx';
import { CallIcon } from './call-icon';

export type CallBarStatus = 'connecting' | 'connected' | 'reconnecting' | 'ended';

export interface CallBarProps {
  status: CallBarStatus;
  microphone: boolean;
  camera: boolean;
  screen: boolean;
  /** `false` esconde o botão de tela (o iOS não compartilha tela na v0.1). */
  screenSupported?: boolean | undefined;
  /** No fim da chamada: mostra `[entrar de novo]`. */
  canRejoin?: boolean | undefined;
  /** A conversa está aberta ao lado (o balão fica marcado). Sem `onChat`, não há balão. */
  chatOpen?: boolean | undefined;
  onMicrophone: () => void;
  onCamera: () => void;
  onScreen: () => void;
  onLeave: () => void;
  onRejoin: () => void;
  onChat?: (() => void) | undefined;
  /** Sai da tela da chamada sem encerrá-la. Sem isto, não há a seta. */
  onBack?: (() => void) | undefined;
  /** No fim da chamada: `[fechar]`. */
  onClose?: (() => void) | undefined;
}

export interface CallStatusProps {
  status: CallBarStatus;
  /** Texto fixo do estado: "reconectando..." ou o motivo do fim da chamada. */
  message?: string | null | undefined;
  /** Aviso passageiro (permissão negada, outra chamada em curso). */
  notice?: string | null | undefined;
}

const STATUS_LINE: Record<Exclude<CallBarStatus, 'ended'>, string> = {
  connecting: '> conectando...',
  connected: '> em chamada',
  reconnecting: '> reconectando...',
};

/**
 * O estado da chamada em **texto** (item 82), numa região `aria-live` para leitores de tela: a linha
 * (`> em chamada`, o motivo do fim) e o aviso passageiro.
 */
export function CallStatus({ status, message, notice }: CallStatusProps) {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-1 text-sm">
      <p className="m-0">
        {status === 'ended' ? (message ?? '> a chamada acabou.') : (message ?? STATUS_LINE[status])}
      </p>
      {notice ? <p className="m-0 text-xs text-muted">{notice}</p> : null}
    </div>
  );
}

function IconButton({
  icon,
  label,
  title,
  pressed,
  danger = false,
  disabled = false,
  onClick,
}: {
  icon: CallIconName;
  /** Nome acessível (o substantivo); o verbo vai no `title`. */
  label: string;
  title: string;
  pressed?: boolean;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        'inline-flex size-12 cursor-pointer items-center justify-center border bg-bg/60 backdrop-blur-md transition-colors outline-none',
        'disabled:pointer-events-none disabled:cursor-default disabled:opacity-30',
        danger
          ? 'border-border text-danger hover:border-danger focus-visible:border-danger'
          : cx(
              'hover:border-fg hover:text-fg focus-visible:border-fg focus-visible:text-fg',
              pressed === false ? 'border-border text-muted' : 'border-fg text-fg',
            ),
      )}
    >
      <CallIcon name={icon} />
    </button>
  );
}

function EndedBar({
  canRejoin,
  onRejoin,
  onClose,
}: Pick<CallBarProps, 'onRejoin' | 'onClose'> & { canRejoin: boolean }) {
  return (
    <div role="toolbar" aria-label="chamada" className="flex flex-wrap justify-center gap-2">
      {canRejoin ? (
        <Button size="sm" onClick={onRejoin}>
          entrar de novo
        </Button>
      ) : null}
      {onClose ? (
        <Button size="sm" onClick={onClose}>
          fechar
        </Button>
      ) : null}
    </div>
  );
}

function MediaButtons({
  microphone,
  camera,
  screen,
  screenSupported,
  frozen,
  onMicrophone,
  onCamera,
  onScreen,
}: Pick<
  CallBarProps,
  'microphone' | 'camera' | 'screen' | 'onMicrophone' | 'onCamera' | 'onScreen'
> & { screenSupported: boolean; frozen: boolean }) {
  return (
    <>
      <IconButton
        icon={microphone ? 'microphone' : 'microphoneOff'}
        label="microfone"
        title={microphone ? 'desligar o microfone' : 'ligar o microfone'}
        pressed={microphone}
        disabled={frozen}
        onClick={onMicrophone}
      />
      <IconButton
        icon={camera ? 'camera' : 'cameraOff'}
        label="câmera"
        title={camera ? 'desligar a câmera' : 'ligar a câmera'}
        pressed={camera}
        disabled={frozen}
        onClick={onCamera}
      />
      {screenSupported ? (
        <IconButton
          icon={screen ? 'screen' : 'screenOff'}
          label="compartilhar a tela"
          title={screen ? 'parar de compartilhar a tela' : 'compartilhar a tela'}
          pressed={screen}
          disabled={frozen}
          onClick={onScreen}
        />
      ) : null}
    </>
  );
}

/**
 * Os controles da chamada, só com ícones (ADR 014): o ícone mostra o estado (riscado = desligado), o
 * nome acessível é o substantivo e `aria-pressed` diz se está ligado. O texto do estado fica em
 * `CallStatus`. Sem o botão de tela onde o aparelho não compartilha.
 */
export function CallBar({
  status,
  screenSupported = true,
  canRejoin = false,
  chatOpen = false,
  onLeave,
  onRejoin,
  onChat,
  onBack,
  onClose,
  ...media
}: CallBarProps) {
  if (status === 'ended') {
    return <EndedBar canRejoin={canRejoin} onRejoin={onRejoin} onClose={onClose} />;
  }
  return (
    <div
      role="toolbar"
      aria-label="chamada"
      className="flex flex-wrap items-center justify-center gap-3"
    >
      {onBack ? (
        <IconButton
          icon="back"
          label="voltar ao app"
          title="voltar ao app (a chamada continua)"
          onClick={onBack}
        />
      ) : null}
      {status === 'connecting' ? null : (
        <MediaButtons
          {...media}
          screenSupported={screenSupported}
          frozen={status === 'reconnecting'}
        />
      )}
      {onChat ? (
        <IconButton
          icon="chat"
          label="conversa"
          title={chatOpen ? 'fechar a conversa' : 'abrir a conversa'}
          pressed={chatOpen}
          onClick={onChat}
        />
      ) : null}
      <IconButton
        icon="leave"
        label="sair da chamada"
        title="sair da chamada"
        danger
        onClick={onLeave}
      />
    </div>
  );
}
