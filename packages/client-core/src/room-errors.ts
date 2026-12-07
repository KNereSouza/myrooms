/** Falha de uma chamada de sala: o `code` do corpo de erro da API (se houver) e o status. */
export interface RoomFailure {
  status: number | null;
  code?: string | null | undefined;
}

const BY_CODE: Record<string, string> = {
  NOT_FRIENDS: 'só amigos entram na mesma sala.',
  MEMBER_KEYS_NOT_SET: 'alguém ainda não criou a frase-senha.',
  RATE_LIMITED: 'muitas salas. espere um minuto.',
  VALIDATION_ERROR: 'confira os membros e o nome da sala.',
  INVALID_MEMBERS: 'confira os membros e o nome da sala.',
  INVALID_ENVELOPE: 'confira os membros e o nome da sala.',
  NOT_FOUND: 'essa sala não existe mais.',
  NOT_OWNER: 'só quem criou a sala gerencia os membros.',
  NOT_A_GROUP: 'só grupos têm membros para gerenciar.',
  KEY_VERSION_CONFLICT: 'a sala mudou. confira e tente de novo.',
};

/** Mensagem (voz da marca) para uma falha em `/api/rooms`. Única para todos os clientes. */
export function roomErrorMessage(failure: RoomFailure): string {
  const byCode = failure.code ? BY_CODE[failure.code] : undefined;
  if (byCode) {
    return byCode;
  }
  if (failure.status === 429) {
    return BY_CODE.RATE_LIMITED as string;
  }
  if (failure.status === 401 || failure.status === 403) {
    return 'sua sessão expirou. entre de novo.';
  }
  return 'não foi possível agora. tente de novo.';
}

const SEND_BY_CODE: Record<string, string> = {
  NOT_FRIENDS: 'vocês não são mais amigos.',
  RATE_LIMITED: 'muitas mensagens. espere um instante.',
  NOT_FOUND: 'você não está mais nessa sala.',
  STALE_KEY_VERSION: 'a chave da sala mudou. tente de novo.',
};

/** Mensagem para um `error` do WebSocket em resposta a um envio. */
export function sendErrorMessage(code: string): string {
  return SEND_BY_CODE[code] ?? 'não foi possível enviar. tente de novo.';
}
