import type { CallIconName } from '@myrooms/design-tokens';
import { Pressable, View } from 'react-native';
import { Button } from '../button/button';
import { type Palette, spacing, usePalette } from '../foundations/theme';
import { TerminalLine } from '../terminal-line/terminal-line';
import {
  type CallBarStatus,
  type CallControl,
  callControls,
  controlHint,
  controlLabel,
  TOUCH_TARGET,
} from './call-format';
import { CallIcon } from './call-icon';

export interface CallBarProps {
  status: CallBarStatus;
  microphone: boolean;
  camera: boolean;
  screen: boolean;
  /** `false` esconde o botão de tela (o iOS não compartilha tela na v0.1). */
  screenSupported?: boolean | undefined;
  /** No fim da chamada: mostra `[entrar de novo]`. */
  canRejoin?: boolean | undefined;
  /** O balão da conversa; sem `onChat`, não há balão. */
  onChat?: (() => void) | undefined;
  onMicrophone: () => void;
  onCamera: () => void;
  onScreen: () => void;
  onLeave: () => void;
  onRejoin: () => void;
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
  connecting: 'conectando...',
  connected: 'em chamada',
  reconnecting: 'reconectando...',
};

/** O estado da chamada em **texto** (item 82), numa região anunciada (`aria-live`). */
export function CallStatus({ status, message, notice }: CallStatusProps) {
  const ended = status === 'ended';
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: spacing[1] }}>
      <TerminalLine tone={ended ? 'muted' : 'fg'} typing={false}>
        {ended ? (message ?? 'a chamada acabou.') : (message ?? STATUS_LINE[status])}
      </TerminalLine>
      {notice ? (
        <TerminalLine tone="muted" typing={false}>
          {notice}
        </TerminalLine>
      ) : null}
    </View>
  );
}

function iconColor(palette: Palette, danger: boolean, off: boolean) {
  if (danger) {
    return palette.danger;
  }
  return off ? palette.muted : palette.fg;
}

/** Botão quadrado só com ícone (ADR 014); a tela cheia o usa para a saída. */
export function CallIconButton({
  icon,
  label,
  hint,
  pressed,
  danger = false,
  disabled = false,
  onPress,
}: {
  icon: CallIconName;
  label: string;
  hint: string;
  pressed?: boolean | undefined;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const palette = usePalette();
  const off = pressed === false;
  const color = iconColor(palette, danger, off);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ selected: pressed ?? false, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: TOUCH_TARGET + 8,
        height: TOUCH_TARGET + 8,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: danger || off ? palette.border : palette.fg,
        backgroundColor: palette.bg,
        opacity: disabled ? 0.3 : 1,
      }}
    >
      <CallIcon name={icon} color={color} />
    </Pressable>
  );
}

/**
 * Os controles da chamada no celular, só com ícones (ADR 014): o ícone mostra o estado (riscado =
 * desligado); o nome acessível é o substantivo e a dica o verbo. Alvo de toque ≥ 44 pt. Sem o botão
 * de tela onde o aparelho não compartilha.
 */
export function CallBar({
  status,
  microphone,
  camera,
  screen,
  screenSupported = true,
  canRejoin = false,
  onChat,
  onMicrophone,
  onCamera,
  onScreen,
  onLeave,
  onRejoin,
  onClose,
}: CallBarProps) {
  const frozen = status === 'reconnecting';
  const target = { minHeight: TOUCH_TARGET, justifyContent: 'center' } as const;
  if (status === 'ended') {
    return (
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing[3] }}>
        {canRejoin ? <Button label="entrar de novo" style={target} onPress={onRejoin} /> : null}
        {onClose ? <Button label="fechar" style={target} onPress={onClose} /> : null}
      </View>
    );
  }
  const state: Record<CallControl, { on: boolean; icon: CallIconName; press: () => void }> = {
    microphone: {
      on: microphone,
      icon: microphone ? 'microphone' : 'microphoneOff',
      press: onMicrophone,
    },
    camera: { on: camera, icon: camera ? 'camera' : 'cameraOff', press: onCamera },
    screen: { on: screen, icon: screen ? 'screen' : 'screenOff', press: onScreen },
    leave: { on: false, icon: 'leave', press: onLeave },
  };
  const buttons = callControls({ status, screenSupported }).map((control) => {
    const s = state[control];
    return (
      <CallIconButton
        key={control}
        icon={s.icon}
        label={controlLabel(control)}
        hint={controlHint(control, s.on)}
        pressed={control === 'leave' ? undefined : s.on}
        danger={control === 'leave'}
        disabled={frozen && control !== 'leave'}
        onPress={s.press}
      />
    );
  });
  const leave = buttons.pop();
  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel="chamada"
      style={{ flexDirection: 'row', justifyContent: 'center', gap: spacing[3] }}
    >
      {buttons}
      {onChat ? (
        <CallIconButton icon="chat" label="conversa" hint="abrir a conversa" onPress={onChat} />
      ) : null}
      {leave}
    </View>
  );
}
