import type { ReactNode } from 'react';
import { View } from 'react-native';
import { gridColumns, splitFeatured } from './call-format';
import { MonoText } from './mono-text';
import { spacing, usePalette } from './theme';

export interface ParticipantItem {
  id: string;
  name: string;
  /** Sou eu: o nome ganha `você`. */
  self: boolean;
  /** O estado já em texto (`microfone ligado · câmera desligada · falando`). */
  statusText: string;
  speaking: boolean;
  /** A mídia dele não decifra: o quadro mostra o texto e **nunca** a imagem. */
  keyless: boolean;
  /** O vídeo ou a tela (a view de vídeo do app). Sem ele, o quadro mostra só o texto. */
  media?: ReactNode | undefined;
}

export interface ParticipantGridProps {
  participants: ParticipantItem[];
  /** Quem está compartilhando a tela: o quadro dele fica em destaque. */
  featuredId?: string | undefined;
}

function Tile({ item, featured }: { item: ParticipantItem; featured: boolean }) {
  const palette = usePalette();
  return (
    <View
      accessibilityLabel={`${item.name}${item.self ? ' (você)' : ''}: ${item.statusText}`}
      style={{
        flexGrow: 1,
        flexBasis: featured ? '100%' : '45%',
        gap: spacing[2],
        borderWidth: 1,
        borderColor: item.speaking ? palette.fg : palette.border,
        padding: spacing[3],
        minHeight: featured ? 192 : 96,
      }}
    >
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {item.media && !item.keyless ? item.media : null}
      </View>
      <MonoText>
        {item.name}
        {item.self ? <MonoText tone="muted"> · você</MonoText> : null}
      </MonoText>
      <MonoText tone="muted" size="xs">
        {item.statusText}
      </MonoText>
    </View>
  );
}

/**
 * Grade de participantes do celular: nome, estados em texto e borda `fg` em quem fala. 1 pessoa em
 * uma coluna, 2 ou mais em duas; a tela compartilhada sobe para um destaque acima da grade.
 */
export function ParticipantGrid({ participants, featuredId }: ParticipantGridProps) {
  const { featured, rest } = splitFeatured(participants, featuredId);
  const columns = gridColumns(rest.length);
  return (
    <View accessibilityLabel="participantes" style={{ gap: spacing[3] }}>
      {featured ? <Tile item={featured} featured /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
        {rest.map((item) => (
          <View key={item.id} style={{ flexBasis: columns === 1 ? '100%' : '45%', flexGrow: 1 }}>
            <Tile item={item} featured={false} />
          </View>
        ))}
      </View>
    </View>
  );
}
