import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { gridColumns, gridRows, splitFeatured } from './call-format';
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
  /**
   * Tela de chamada: a grade enche a altura (linhas iguais); o destaque (a tela compartilhada) fica
   * com o espaço que sobra e os outros numa faixa rolável embaixo.
   */
  fill?: boolean | undefined;
}

const tileBasis = (featured: boolean) => (featured ? '100%' : '45%');
const tileMinHeight = (featured: boolean) => (featured ? 192 : 96);

function Tile({
  item,
  featured,
  fill,
}: {
  item: ParticipantItem;
  featured: boolean;
  fill: boolean;
}) {
  const palette = usePalette();
  const basis = fill ? 0 : tileBasis(featured);
  const minHeight = fill ? 0 : tileMinHeight(featured);
  return (
    <View
      accessibilityLabel={`${item.name}${item.self ? ' (você)' : ''}: ${item.statusText}`}
      style={{
        flex: fill ? 1 : undefined,
        flexGrow: 1,
        flexBasis: basis,
        gap: spacing[2],
        borderWidth: 1,
        borderColor: item.speaking ? palette.fg : palette.border,
        padding: spacing[3],
        minHeight: minHeight,
      }}
    >
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {item.media && !item.keyless ? item.media : null}
      </View>
      <MonoText numberOfLines={1}>
        {item.name}
        {item.self ? <MonoText tone="muted"> · você</MonoText> : null}
      </MonoText>
      <MonoText tone="muted" size="xs" numberOfLines={2}>
        {item.statusText}
      </MonoText>
    </View>
  );
}

/**
 * Grade de participantes do celular: nome, estados em texto e borda `fg` em quem fala. 1 pessoa em
 * uma coluna, 2 ou mais em duas; a tela compartilhada sobe para um destaque. Com `fill` (a tela de
 * chamada) a grade enche a altura e o destaque vira o palco, com os outros numa faixa embaixo.
 */
export function ParticipantGrid({ participants, featuredId, fill = false }: ParticipantGridProps) {
  const { featured, rest } = splitFeatured(participants, featuredId);
  const columns = gridColumns(rest.length);
  if (fill) {
    return (
      <View accessibilityLabel="participantes" style={{ flex: 1, gap: spacing[3] }}>
        {featured ? (
          <View style={{ flex: 1 }}>
            <Tile item={featured} featured fill />
          </View>
        ) : null}
        {featured ? (
          <ScrollView
            horizontal
            style={{ flexGrow: 0 }}
            contentContainerStyle={{ gap: spacing[3] }}
            showsHorizontalScrollIndicator={false}
          >
            {rest.map((item) => (
              <View key={item.id} style={{ width: 160, height: 112 }}>
                <Tile item={item} featured={false} fill />
              </View>
            ))}
          </ScrollView>
        ) : (
          <View style={{ flex: 1, gap: spacing[3] }}>
            {gridRows(rest, columns).map((row) => (
              <View
                key={row.map((i) => i.id).join('|')}
                style={{ flex: 1, flexDirection: 'row', gap: spacing[3] }}
              >
                {row.map((item) => (
                  <Tile key={item.id} item={item} featured={false} fill />
                ))}
              </View>
            ))}
          </View>
        )}
      </View>
    );
  }
  return (
    <View accessibilityLabel="participantes" style={{ gap: spacing[3] }}>
      {featured ? <Tile item={featured} featured fill={false} /> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
        {rest.map((item) => (
          <View key={item.id} style={{ flexBasis: columns === 1 ? '100%' : '45%', flexGrow: 1 }}>
            <Tile item={item} featured={false} fill={false} />
          </View>
        ))}
      </View>
    </View>
  );
}
