import { opacity } from '@myrooms/design-tokens';
import { useState } from 'react';
import { TextInput, type TextInputProps, View } from 'react-native';
import { Button } from '../button/button';
import { Frosted } from '../foundations/frosted';
import { MonoText } from '../foundations/mono-text';
import { FONT, fontSize, type Palette, spacing, usePalette } from '../foundations/theme';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface InputProps extends TextInputProps {
  label?: string | undefined;
  hint?: string | undefined;
  error?: string | null | undefined;
  /** Com `secureTextEntry`: mostra `[ver]`/`[ocultar]` dentro do campo. */
  revealable?: boolean | undefined;
  /** Controla se o texto está visível (padrão: o campo cuida disso sozinho, oculto). */
  revealed?: boolean | undefined;
  onRevealedChange?: ((revealed: boolean) => void) | undefined;
}

/** Borda: erro (`danger`) > foco (`fg`) > repouso (`border`). */
function inputBorderColor(palette: Palette, hasError: boolean, focused: boolean): string {
  if (hasError) {
    return palette.danger;
  }
  return focused ? palette.fg : palette.border;
}

/** Linha abaixo do campo: o erro (anunciado) tem prioridade sobre a dica. */
function FieldMessage({ error, hint }: Pick<InputProps, 'error' | 'hint'>) {
  if (error) {
    return (
      <TerminalLine tone="danger" accessibilityRole="alert">
        {error}
      </TerminalLine>
    );
  }
  return hint ? <TerminalLine>{hint}</TerminalLine> : null;
}

/**
 * Campo com hairline sobre fundo `bg` translúcido com blur; foco troca a borda para `fg`, erro para
 * `danger`. Senhas podem ser reveladas com `revealable`.
 */
export function Input({
  label,
  hint,
  error,
  editable = true,
  secureTextEntry,
  revealable = false,
  revealed,
  onRevealedChange,
  onFocus,
  onBlur,
  style,
  ...rest
}: InputProps) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  const [ownRevealed, setOwnRevealed] = useState(false);
  const borderColor = inputBorderColor(palette, Boolean(error), focused);
  const canReveal = revealable && Boolean(secureTextEntry);
  const visible = revealed ?? ownRevealed;
  return (
    <View style={{ gap: spacing[2], opacity: editable ? 1 : opacity.disabled }}>
      {label ? (
        <MonoText tone="muted" size="xs">
          {label}
        </MonoText>
      ) : null}
      <Frosted style={{ borderWidth: 1, borderColor, justifyContent: 'center' }}>
        <TextInput
          accessibilityLabel={label}
          editable={editable}
          secureTextEntry={secureTextEntry && !(canReveal && visible)}
          placeholderTextColor={palette.muted}
          selectionColor={palette.fg}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            {
              // Acima do blur e do véu de `bg` (no react-native-web o campo é `static` e ficaria atrás).
              position: 'relative',
              zIndex: 1,
              color: palette.fg,
              fontFamily: FONT.regular,
              fontSize: fontSize.sm,
              paddingVertical: spacing[2],
              paddingLeft: spacing[3],
              paddingRight: canReveal ? spacing[12] + spacing[6] : spacing[3],
            },
            style,
          ]}
          {...rest}
        />
        {canReveal ? (
          <View style={{ position: 'absolute', right: spacing[3] }}>
            <Button
              variant="link"
              label={visible ? 'ocultar' : 'ver'}
              onPress={() => {
                setOwnRevealed(!visible);
                onRevealedChange?.(!visible);
              }}
            />
          </View>
        ) : null}
      </Frosted>
      <FieldMessage error={error} hint={hint} />
    </View>
  );
}
