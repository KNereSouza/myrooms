import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
import { splitFeatured } from './call-format';

export interface ParticipantItem {
  id: string;
  name: string;
  /** Sou eu: o nome ganha `você`. */
  self: boolean;
  /** O estado completo em texto: o nome acessível do quadro. */
  statusText: string;
  speaking: boolean;
  /** Microfone desligado: o quadro mostra `mudo`. */
  muted: boolean;
  /** A mídia dele não decifra: o quadro mostra o texto e **nunca** a imagem. */
  keyless: boolean;
  /** O vídeo ou a tela (a view de vídeo do app). Sem ele, o quadro mostra a inicial do nome. */
  media?: ReactNode | undefined;
}

export interface ParticipantGridProps {
  participants: ParticipantItem[];
  /** Quem está compartilhando a tela: o quadro dele vira o palco. */
  featuredId?: string | undefined;
  /** Lado, em pt, dos quadrados 1:1 (o app calcula com `fitSquares` sobre a área medida). */
  tileSize?: number | undefined;
}

/** Lado dos quadrados da faixa embaixo do palco (item 80). */
const STRIP_SIDE = 112;

function Tile({
  item,
  side,
}: {
  item: ParticipantItem;
  /** Sem lado, o quadro enche o espaço (o palco). */
  side?: number | undefined;
}) {
  const palette = usePalette();
  const sized = side === undefined ? { flex: 1 } : { width: side, height: side };
  return (
    <View
      accessible
      accessibilityLabel={`${item.name}${item.self ? ' (você)' : ''}: ${item.statusText}`}
      style={{
        ...sized,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: item.speaking ? palette.fg : palette.border,
      }}
    >
      {item.media && !item.keyless ? (
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
          {item.media}
        </View>
      ) : (
        <View style={{ alignItems: 'center', gap: spacing[1] }}>
          <MonoText size="lg">{item.name.slice(0, 1).toUpperCase()}</MonoText>
          {item.keyless ? (
            <MonoText tone="muted" size="xs">
              sem chave
            </MonoText>
          ) : null}
        </View>
      )}
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          flexDirection: 'row',
          gap: spacing[2],
          paddingHorizontal: spacing[2],
          paddingVertical: spacing[1],
          backgroundColor: palette.bg,
          opacity: 0.9,
        }}
      >
        <MonoText size="xs" numberOfLines={1} style={{ flexShrink: 1 }}>
          {item.name}
          {item.self ? ' · você' : ''}
        </MonoText>
        {item.muted ? (
          <MonoText size="xs" tone="muted">
            mudo
          </MonoText>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Participantes em **quadrados 1:1** (itens 77 a 80), centralizados, com o nome e `mudo` sobre o
 * quadro; quem fala ganha borda `fg`. Com `featuredId` (a tela compartilhada) o palco enche o espaço
 * e os outros viram uma faixa de quadrados fixos embaixo.
 */
export function ParticipantGrid({ participants, featuredId, tileSize }: ParticipantGridProps) {
  const { featured, rest } = splitFeatured(participants, featuredId);
  if (featured) {
    return (
      <View accessibilityLabel="participantes" style={{ flex: 1, gap: spacing[3] }}>
        <View style={{ flex: 1 }}>
          <Tile item={featured} />
        </View>
        <ScrollView
          horizontal
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ gap: spacing[3], flexGrow: 1, justifyContent: 'center' }}
          showsHorizontalScrollIndicator={false}
        >
          {rest.map((item) => (
            <Tile key={item.id} item={item} side={STRIP_SIDE} />
          ))}
        </ScrollView>
      </View>
    );
  }
  return (
    <View
      accessibilityLabel="participantes"
      style={{
        flex: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignContent: 'center',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing[3],
      }}
    >
      {rest.map((item) => (
        <Tile key={item.id} item={item} side={tileSize ?? STRIP_SIDE} />
      ))}
    </View>
  );
}
