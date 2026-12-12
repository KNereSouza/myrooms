import { opacity } from '@myrooms/design-tokens';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { composerState, MESSAGE_LIMIT } from './chat-format';
import { Frosted } from './frosted';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { FONT, fontSize, spacing, usePalette } from './theme';

/** Altura mínima do campo e lado do botão `↵`: os dois formam um quadrado lado a lado. */
const CONTROL = 44;

export interface ComposerProps {
  /** Devolve `null` se aceitou a mensagem, ou o texto do erro (o campo é mantido). */
  onSend: (text: string) => Promise<string | null>;
  onTyping?: (() => void) | undefined;
  disabled?: boolean | undefined;
  limit?: number | undefined;
}

/**
 * Compositor (mobile): campo de várias linhas (o `return` do teclado quebra a linha), `↵` quadrado
 * (da altura do campo) e o contador `n/4000` à direita quando há texto. Passando do limite o texto avisa e o envio fica desligado.
 */
export function Composer({
  onSend,
  onTyping,
  disabled = false,
  limit = MESSAGE_LIMIT,
}: ComposerProps) {
  const palette = usePalette();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const state = composerState(text, limit);
  const sendable = !(disabled || busy) && state.canSend;
  const border = focused ? palette.fg : palette.border;

  const submit = async () => {
    if (!state.canSend || busy || disabled) {
      return;
    }
    setBusy(true);
    const failure = await onSend(text);
    setBusy(false);
    setError(failure);
    if (!failure) {
      setText('');
    }
  };

  return (
    <View style={{ gap: spacing[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing[3] }}>
        <Frosted
          style={{
            flex: 1,
            minHeight: CONTROL,
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: state.over ? palette.danger : border,
          }}
        >
          <TextInput
            accessibilityLabel="mensagem"
            multiline
            editable={!disabled}
            value={text}
            placeholder="escreva uma mensagem"
            placeholderTextColor={palette.muted}
            selectionColor={palette.fg}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChangeText={(value) => {
              setText(value);
              setError(null);
              onTyping?.();
            }}
            style={{
              position: 'relative',
              zIndex: 1,
              maxHeight: 120,
              color: palette.fg,
              fontFamily: FONT.regular,
              fontSize: fontSize.sm,
              paddingVertical: spacing[2],
              paddingHorizontal: spacing[3],
            }}
          />
        </Frosted>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="enviar"
          accessibilityState={{ disabled: !sendable }}
          disabled={!sendable}
          onPress={() => void submit()}
          style={({ pressed }) => ({
            width: CONTROL,
            height: CONTROL,
            // Sempre 1x1: quando o campo cresce, só ele cresce; o botão fica embaixo, do mesmo tamanho.
            alignSelf: 'flex-end',
            opacity: sendable ? 1 : opacity.disabled,
            borderWidth: 1,
            borderColor: pressed ? palette.fg : palette.border,
          })}
        >
          <Frosted style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <MonoText
              tone="muted"
              size="2xl"
              allowFontScaling={false}
              // Caixa de linha igual ao corpo da fonte e sem folga extra: o glifo (que vem de uma
              // fonte de reserva) fica no centro geométrico do botão, na horizontal e na vertical.
              style={{
                lineHeight: fontSize['2xl'],
                textAlign: 'center',
                textAlignVertical: 'center',
                includeFontPadding: false,
              }}
            >
              ↵
            </MonoText>
          </Frosted>
        </Pressable>
      </View>
      {state.count > 0 ? (
        <MonoText size="xs" tone={state.over ? 'danger' : 'muted'} style={{ textAlign: 'right' }}>
          {`${state.count}/${limit}${state.over ? ' [acima do limite]' : ''}`}
        </MonoText>
      ) : null}
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
    </View>
  );
}
