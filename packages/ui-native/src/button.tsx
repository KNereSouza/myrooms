import { opacity } from '@myrooms/design-tokens';
import { useState } from 'react';
import { Pressable, type PressableProps, View } from 'react-native';
import { MonoText } from './mono-text';
import { spacing, usePalette } from './theme';

export interface ButtonProps extends Omit<PressableProps, 'children'> {
  /** Rótulo em minúsculas, de preferência um verbo. */
  label: string;
  variant?: 'bordered' | 'link' | undefined;
  tone?: 'default' | 'danger' | undefined;
  brackets?: boolean | undefined;
}

/** Botão de colchetes `[verbo]`. Pressionado/foco troca texto e borda para `fg`. */
export function Button({
  label,
  variant = 'bordered',
  tone = 'default',
  brackets = true,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const palette = usePalette();
  const [focused, setFocused] = useState(false);
  const text = brackets ? `[${label}]` : label;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={(state) => [
        { opacity: disabled ? opacity.disabled : 1 },
        typeof style === 'function' ? style(state) : style,
      ]}
      {...rest}
    >
      {({ pressed }) => {
        const active = pressed || focused;
        const color = tone === 'danger' ? 'danger' : active ? 'fg' : 'muted';
        return variant === 'bordered' ? (
          <View
            style={{
              borderWidth: 1,
              borderColor:
                tone === 'danger' && active ? palette.danger : active ? palette.fg : palette.border,
              paddingVertical: spacing[3],
              paddingHorizontal: spacing[4],
              alignItems: 'center',
            }}
          >
            <MonoText tone={color}>{text}</MonoText>
          </View>
        ) : (
          <MonoText
            tone={color}
            size="xs"
            style={active ? { textDecorationLine: 'underline' } : null}
          >
            {text}
          </MonoText>
        );
      }}
    </Pressable>
  );
}
