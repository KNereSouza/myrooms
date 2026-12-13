/** Rota da tela de chamada (fora da casca do app, sem a barra lateral). */
export const callPath = (roomId: string) => `/chamada/${roomId}`;

/** Rota da conversa da sala. */
export const roomPath = (roomId: string) => `/salas/${roomId}`;

/**
 * Para onde a tela de chamada manda de volta: a conversa, quando você não está (mais) na chamada
 * desta sala; `null` fica onde está. Uma chamada encerrada (`ended`) fica até o `[fechar]`.
 */
export function callScreenRedirect(
  call: { status: string; roomId: string | null },
  roomId: string,
): string | null {
  return call.roomId === roomId && call.status !== 'idle' ? null : roomPath(roomId);
}
