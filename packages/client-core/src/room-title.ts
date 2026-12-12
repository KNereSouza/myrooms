/** Título de uma sala sem nome (e de uma DM cuja outra pessoa não se encontra). */
export const UNNAMED_ROOM = 'sem nome';

interface Titled {
  type: 'dm' | 'group';
  name: string | null;
  members: ReadonlyArray<{ id: string; name: string }>;
}

/** DM: o nome da outra pessoa; grupo: o nome da sala; sem nome: "sem nome". */
export function roomTitle(room: Titled, selfId: string): string {
  const title =
    room.type === 'dm' ? room.members.find((m) => m.id !== selfId)?.name : room.name?.trim();
  return title ? title : UNNAMED_ROOM;
}

/** "Bia está digitando...", "Bia e Caio estão digitando...", ou `null` se ninguém digita. */
export function typingLabel(names: readonly string[]): string | null {
  const [first, second, third] = names;
  if (first === undefined) {
    return null;
  }
  if (second === undefined) {
    return `${first} está digitando...`;
  }
  return third === undefined
    ? `${first} e ${second} estão digitando...`
    : 'várias pessoas estão digitando...';
}
