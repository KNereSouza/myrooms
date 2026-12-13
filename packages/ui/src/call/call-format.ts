/** Colunas da grade (spec `chamadas.md`, item 53): 1 pessoa, 2, 3 a 4 e 5 ou mais. */
export function gridColumns(count: number): 1 | 2 | 3 {
  if (count <= 1) {
    return 1;
  }
  return count <= 4 ? 2 : 3;
}

/** Separa o quadro em destaque (a tela compartilhada) do resto; sem destaque, tudo fica na grade. */
export function splitFeatured<T extends { id: string }>(
  items: T[],
  featuredId: string | undefined,
): { featured: T | null; rest: T[] } {
  const featured = items.find((item) => item.id === featuredId) ?? null;
  return { featured, rest: featured ? items.filter((item) => item !== featured) : items };
}
