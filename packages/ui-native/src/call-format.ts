export type CallBarStatus = 'connecting' | 'connected' | 'reconnecting' | 'ended';
export type CallControl = 'microphone' | 'camera' | 'screen' | 'leave';

/** Menor lado de um alvo de toque (spec `chamadas.md`, item 57). */
export const TOUCH_TARGET = 44;

/** Colunas da grade no celular: 1 pessoa em uma coluna; 2 ou mais em duas (a tela é estreita). */
export function gridColumns(count: number): 1 | 2 {
  return count <= 1 ? 1 : 2;
}

/** Separa o quadro em destaque (a tela compartilhada) do resto; sem destaque, tudo fica na grade. */
export function splitFeatured<T extends { id: string }>(
  items: T[],
  featuredId: string | undefined,
): { featured: T | null; rest: T[] } {
  const featured = items.find((item) => item.id === featuredId) ?? null;
  return { featured, rest: featured ? items.filter((item) => item !== featured) : items };
}

/** Quais controles a barra mostra: `[tela]` some onde o aparelho não compartilha (iOS). */
export function callControls(input: {
  status: CallBarStatus;
  screenSupported: boolean;
}): CallControl[] {
  if (input.status === 'ended') {
    return [];
  }
  if (input.status === 'connecting') {
    return ['leave'];
  }
  return input.screenSupported
    ? ['microphone', 'camera', 'screen', 'leave']
    : ['microphone', 'camera', 'leave'];
}

/** Quebra a lista em linhas de `columns` itens (a última pode ter menos). */
export function gridRows<T>(items: T[], columns: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += columns) {
    rows.push(items.slice(i, i + columns));
  }
  return rows;
}
