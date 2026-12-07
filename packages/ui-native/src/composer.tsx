import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Button } from './button';
import { composerState, MESSAGE_LIMIT } from './chat-format';
import { Frosted } from './frosted';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { FONT, fontSize, spacing, usePalette } from './theme';

export interface ComposerProps {
  /** Devolve `null` se aceitou a mensagem, ou o texto do erro (o campo é mantido). */
  onSend: (text: string) => Promise<string | null>;
  onTyping?: (() => void) | undefined;
  disabled?: boolean | undefined;
  limit?: number | undefined;
}

/**
 * Compositor (mobile): campo de várias linhas (o `return` do teclado quebra a linha), `[enviar]` e
 * o contador `n/4000`. Passando do limite o texto avisa e o envio fica desligado.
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
        <Button
          label="enviar"
          disabled={disabled || busy || !state.canSend}
          onPress={() => void submit()}
        />
      </View>
      <MonoText size="xs" tone={state.over ? 'danger' : 'muted'}>
        {`${state.count}/${limit}${state.over ? ' [acima do limite]' : ''}`}
      </MonoText>
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
    </View>
  );
}
