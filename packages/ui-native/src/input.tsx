import { opacity } from '@myrooms/design-tokens';
import { useState } from 'react';
import { TextInput, type TextInputProps, View } from 'react-native';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { FONT, fontSize, type Palette, spacing, usePalette } from './theme';

export interface InputProps extends TextInputProps {
  label?: string | undefined;
  hint?: string | undefined;
  error?: string | null | undefined;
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

/** Campo com hairline; foco troca a borda para `fg`, erro para `danger`. */
export function Input({
  label,
  hint,
  error,
  editable = true,
  onFocus,
  onBlur,
  style,
  ...rest
}: InputProps) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  const borderColor = inputBorderColor(palette, Boolean(error), focused);
  return (
    <View style={{ gap: spacing[2], opacity: editable ? 1 : opacity.disabled }}>
      {label ? (
        <MonoText tone="muted" size="xs">
          {label}
        </MonoText>
      ) : null}
      <TextInput
        accessibilityLabel={label}
        editable={editable}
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
            borderWidth: 1,
            borderColor,
            color: palette.fg,
            fontFamily: FONT.regular,
            fontSize: fontSize.sm,
            paddingVertical: spacing[2],
            paddingHorizontal: spacing[3],
          },
          style,
        ]}
        {...rest}
      />
      <FieldMessage error={error} hint={hint} />
    </View>
  );
}
