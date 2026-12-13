import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';

/** `idle`: só o cartão (o arquivo não foi baixado); o resto acompanha o download. */
export type AttachmentTransfer = 'idle' | 'downloading' | 'ready' | 'failed';

export interface AttachmentItem {
  /** Sempre texto. */
  name: string;
  /** "2,3 MB", já pronto. */
  sizeLabel: string;
  /** Os metadados não abriram: o cartão vira `[anexo ilegível]`. */
  unreadable?: boolean | undefined;
  transfer: AttachmentTransfer;
  /** Só em `failed`: o motivo, na voz da marca. */
  error?: string | undefined;
}

export interface AttachmentCardProps {
  attachment: AttachmentItem;
  /** As próprias ficam com a borda `fg`, como o balão. */
  mine: boolean;
  /** Só depois de a mensagem ser enviada. */
  canDownload: boolean;
  onDownload: () => void;
}

/**
 * Anexo na conversa (mobile): `[arquivo] nome · 2,3 MB` e a ação. O estado (`baixando...`,
 * `pronto`, `[falhou]`) é sempre texto, nunca só cor. Nome longo corta no fim.
 */
export function AttachmentCard({ attachment, mine, canDownload, onDownload }: AttachmentCardProps) {
  const palette = usePalette();
  const box = {
    maxWidth: '94%',
    borderWidth: 1,
    borderColor: mine ? palette.fg : palette.border,
    paddingVertical: spacing[2],
    paddingHorizontal: spacing[3],
    gap: spacing[1],
  } as const;
  if (attachment.unreadable) {
    return (
      <View style={box}>
        <MonoText tone="muted">[anexo ilegível]</MonoText>
      </View>
    );
  }
  const { name, sizeLabel, transfer, error } = attachment;
  return (
    <View accessible accessibilityLabel={`anexo ${name}, ${sizeLabel}`} style={box}>
      <View style={{ flexDirection: 'row', gap: spacing[2] }}>
        <MonoText tone="muted">[arquivo]</MonoText>
        <MonoText numberOfLines={1} ellipsizeMode="tail" style={{ flexShrink: 1 }}>
          {name}
        </MonoText>
        <MonoText tone="muted">{`· ${sizeLabel}`}</MonoText>
      </View>
      {transfer === 'downloading' ? (
        <MonoText size="xs" tone="muted" accessibilityLiveRegion="polite">
          baixando...
        </MonoText>
      ) : null}
      {transfer === 'ready' ? (
        <MonoText size="xs" tone="muted" accessibilityLiveRegion="polite">
          pronto
        </MonoText>
      ) : null}
      {transfer === 'failed' ? (
        <View
          accessibilityRole="alert"
          style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}
        >
          <MonoText size="xs" tone="danger">
            [falhou]
          </MonoText>
          {error ? (
            <MonoText size="xs" tone="muted">
              {error}
            </MonoText>
          ) : null}
        </View>
      ) : null}
      {canDownload && transfer !== 'downloading' ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <Button
            variant="link"
            label={transfer === 'failed' ? 'tentar de novo' : 'baixar'}
            accessibilityLabel={
              transfer === 'failed' ? `tentar de novo: baixar ${name}` : `baixar ${name}`
            }
            hitSlop={12}
            onPress={onDownload}
          />
        </View>
      ) : null}
    </View>
  );
}
