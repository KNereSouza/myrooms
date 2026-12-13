import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
import { TOUCH_TARGET } from './call-format';

export interface CallBannerProps {
  /** "em chamada · Bia, Caio", já pronto. */
  label: string;
  onJoin: () => void;
  /** Já está em uma chamada: o botão fica desligado. */
  disabled?: boolean | undefined;
}

/** Faixa na conversa quando há chamada ativa: `em chamada · nomes` e `[entrar]`. */
export function CallBanner({ label, onJoin, disabled = false }: CallBannerProps) {
  const palette = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: spacing[3],
        borderWidth: 1,
        borderColor: palette.border,
        paddingHorizontal: spacing[3],
        paddingVertical: spacing[2],
      }}
    >
      <MonoText numberOfLines={1} style={{ flexShrink: 1 }}>
        {label}
      </MonoText>
      <Button
        label="entrar"
        disabled={disabled}
        style={{ minHeight: TOUCH_TARGET, justifyContent: 'center' }}
        onPress={onJoin}
      />
    </View>
  );
}
