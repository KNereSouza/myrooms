import { View } from 'react-native';
import { Button } from './button';
import { type CallBarStatus, type CallControl, callControls, TOUCH_TARGET } from './call-format';
import { TerminalLine } from './terminal-line';
import { spacing } from './theme';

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
  connecting: 'conectando...',
  connected: 'em chamada',
  reconnecting: 'reconectando...',
};

/**
 * Barra da chamada no celular: o estado em **texto** (`> em chamada`, `[microfone ligado]`), nunca
 * só cor; todo botão com alvo de toque de 44 pt. Sem `[tela]` onde o aparelho não compartilha.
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
  const frozen = status === 'reconnecting';
  const controls = callControls({ status, screenSupported });
  const target = { minHeight: TOUCH_TARGET, justifyContent: 'center' } as const;
  const buttons: Record<CallControl, React.ReactNode> = {
    microphone: (
      <Button
        key="microphone"
        label={microphone ? 'microfone ligado' : 'microfone desligado'}
        accessibilityState={{ selected: microphone, disabled: frozen }}
        disabled={frozen}
        style={target}
        onPress={onMicrophone}
      />
    ),
    camera: (
      <Button
        key="camera"
        label={camera ? 'câmera ligada' : 'câmera desligada'}
        accessibilityState={{ selected: camera, disabled: frozen }}
        disabled={frozen}
        style={target}
        onPress={onCamera}
      />
    ),
    screen: (
      <Button
        key="screen"
        label={screen ? 'tela compartilhando' : 'tela desligada'}
        accessibilityState={{ selected: screen, disabled: frozen }}
        disabled={frozen}
        style={target}
        onPress={onScreen}
      />
    ),
    leave: <Button key="leave" label="sair" tone="danger" style={target} onPress={onLeave} />,
  };
  return (
    <View accessibilityLabel="chamada" style={{ gap: spacing[3] }}>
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
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
        {controls.map((control) => buttons[control])}
        {ended && canRejoin ? (
          <Button label="entrar de novo" style={target} onPress={onRejoin} />
        ) : null}
      </View>
    </View>
  );
}
