import type { CallParticipantRow } from './call-store';

/** O estado de um participante em texto (nunca só cor ou ícone): spec `chamadas.md`, itens 40 e 46. */
export function participantStatus(
  row: Pick<CallParticipantRow, 'microphone' | 'camera' | 'screen' | 'speaking' | 'keyless'>,
): string {
  if (row.keyless) {
    return 'sem chave';
  }
  return [
    row.microphone ? 'microfone ligado' : 'microfone desligado',
    row.camera ? 'câmera ligada' : 'câmera desligada',
    ...(row.screen ? ['compartilhando a tela'] : []),
    ...(row.speaking ? ['falando'] : []),
  ].join(' · ');
}

/** "em chamada · Bia, Caio" para a sala que tem gente na chamada; `null` se não tem ninguém. */
export function activeLabel(
  participantIds: string[] | undefined,
  nameOf: (userId: string) => string,
): string | null {
  return participantIds && participantIds.length > 0
    ? `em chamada · ${participantIds.map(nameOf).join(', ')}`
    : null;
}

/** O aviso de permissão negada: a tela oferece o atalho para os ajustes do sistema (item 70). */
export function needsSystemSettings(notice: string | null): boolean {
  return notice?.includes('configurações do sistema') ?? false;
}

/** Um quadro da tela de chamada: a câmera (ou o avatar) de alguém, ou a tela que alguém compartilha. */
export interface CallTile {
  /** `id` da pessoa; `id:screen` no quadro da tela dela. */
  key: string;
  participantId: string;
  source: 'camera' | 'screen';
  name: string;
  self: boolean;
  statusText: string;
  speaking: boolean;
  keyless: boolean;
  /** Microfone desligado (o quadro mostra `mudo`). */
  muted: boolean;
  /** Há imagem para mostrar (câmera ligada, ou a tela) e a mídia decifra. */
  hasVideo: boolean;
}

/**
 * Os quadros da chamada. Cada pessoa tem o seu; quem compartilha a tela ganha **também** um quadro
 * só da tela (no começo da lista), e o primeiro deles é o destaque. Sem chave: só o texto, e a tela
 * dele não vira quadro (não dá para decifrar).
 */
export function callTiles(rows: CallParticipantRow[]): {
  tiles: CallTile[];
  featuredKey: string | undefined;
} {
  const screens: CallTile[] = rows
    .filter((r) => r.screen && !r.keyless)
    .map((r) => ({
      key: `${r.id}:screen`,
      participantId: r.id,
      source: 'screen',
      name: `${r.name} · tela`,
      self: r.self,
      statusText: 'compartilhando a tela',
      speaking: false,
      keyless: false,
      muted: false,
      hasVideo: true,
    }));
  const people: CallTile[] = rows.map((r) => ({
    key: r.id,
    participantId: r.id,
    source: 'camera',
    name: r.name,
    self: r.self,
    statusText: participantStatus(r),
    speaking: r.speaking,
    keyless: r.keyless,
    muted: !r.microphone,
    hasVideo: r.camera && !r.keyless,
  }));
  return { tiles: [...screens, ...people], featuredKey: screens[0]?.key };
}

/**
 * O maior quadrado 1:1 que cabe `count` vezes na área `width` x `height` com `gap` entre eles (item
 * 77): tenta de 1 a `count` colunas e fica com a que dá o maior lado (em empate, a com menos colunas).
 */
export function fitSquares(
  count: number,
  width: number,
  height: number,
  gap: number,
): { side: number; columns: number } {
  if (count <= 0) {
    return { side: 0, columns: 0 };
  }
  let best = { side: 0, columns: 1 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const side = Math.floor(
      Math.min((width - gap * (columns - 1)) / columns, (height - gap * (rows - 1)) / rows),
    );
    if (side > best.side) {
      best = { side, columns };
    }
  }
  return best;
}
