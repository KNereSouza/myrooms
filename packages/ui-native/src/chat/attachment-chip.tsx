import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';

export interface AttachmentChipProps {
  name: string;
  /** "2,3 MB", já pronto. */
  sizeLabel: string;
  /** Tira o arquivo escolhido (antes de enviar). */
  onRemove: () => void;
  /** Enquanto envia não dá para tirar. */
  disabled?: boolean | undefined;
}

/** A etiqueta do arquivo escolhido, acima do campo: `[arquivo] nome · 2,3 MB [x]`. */
export function AttachmentChip({ name, sizeLabel, onRemove, disabled }: AttachmentChipProps) {
  const palette = usePalette();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        maxWidth: '100%',
        gap: spacing[2],
        borderWidth: 1,
        borderColor: palette.border,
        paddingVertical: spacing[1],
        paddingHorizontal: spacing[2],
      }}
    >
      <MonoText size="xs" tone="muted">
        [arquivo]
      </MonoText>
      <MonoText size="xs" numberOfLines={1} ellipsizeMode="tail" style={{ flexShrink: 1 }}>
        {name}
      </MonoText>
      <MonoText size="xs" tone="muted">{`· ${sizeLabel}`}</MonoText>
      <Button
        variant="link"
        label="x"
        accessibilityLabel={`x: tirar o arquivo ${name}`}
        disabled={disabled}
        hitSlop={12}
        onPress={onRemove}
      />
    </View>
  );
}
