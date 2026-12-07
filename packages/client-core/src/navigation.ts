/** Destinos de primeiro nível do app. Um novo só entra com decisão explícita (`navegacao.md`). */
export type Destination = 'amigos' | 'salas' | 'conta';
export type NavigationPlatform = 'desktop' | 'mobile';

const BY_PLATFORM: Record<NavigationPlatform, readonly Destination[]> = {
  // Barra lateral: amigos em cima, depois as salas (lista que cresce), conta no rodapé.
  desktop: ['amigos', 'salas', 'conta'],
  // Abas embaixo: o que mais se usa (salas) primeiro.
  mobile: ['salas', 'amigos', 'conta'],
};

/** Os destinos na ordem em que aparecem em cada plataforma. */
export function destinationsFor(platform: NavigationPlatform): readonly Destination[] {
  return BY_PLATFORM[platform];
}

/** Onde o app abre: nas salas se há alguma; senão em amigos (de onde nasce a primeira). */
export function initialDestination(state: { roomCount: number }): Destination {
  return state.roomCount > 0 ? 'salas' : 'amigos';
}

/** Texto do contador de um destino: nada para zero; `99+` a partir de 100. */
export function badgeLabel(count: number): string | null {
  if (!Number.isInteger(count) || count <= 0) {
    return null;
  }
  return count > 99 ? '99+' : String(count);
}
