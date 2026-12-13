/** Separa o quadro em destaque (a tela compartilhada) do resto; sem destaque, tudo fica na grade. */
export function splitFeatured<T extends { id: string }>(
  items: T[],
  featuredId: string | undefined,
): { featured: T | null; rest: T[] } {
  const featured = items.find((item) => item.id === featuredId) ?? null;
  return { featured, rest: featured ? items.filter((item) => item !== featured) : items };
}
