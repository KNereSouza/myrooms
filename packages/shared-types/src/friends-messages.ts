/** Falha de uma chamada de amizade: o `code` do corpo de erro da API (se houver) e o status. */
export interface FriendFailure {
  status: number | null;
  code?: string | null | undefined;
}

const BY_CODE: Record<string, string> = {
  USER_NOT_FOUND: 'ninguém com esse e-mail no myrooms.',
  CANNOT_ADD_SELF: 'esse é o seu próprio e-mail.',
  ALREADY_REQUESTED: 'você já enviou um pedido para essa pessoa.',
  ALREADY_FRIENDS: 'vocês já são amigos.',
  USER_BLOCKED: 'você bloqueou essa pessoa. desbloqueie para pedir.',
  RATE_LIMITED: 'muitos pedidos. espere um minuto.',
  VALIDATION_ERROR: 'e-mail inválido.',
  NOT_PENDING: 'esse pedido já foi respondido.',
  NOT_FOUND: 'essa amizade não existe mais.',
};

/**
 * Mensagem (voz da marca) para uma falha em `/api/friends`. O `code` vem antes do status, porque
 * o mesmo 404 vale `USER_NOT_FOUND` (pedido) e `NOT_FOUND` (amizade). Única para todos os clientes.
 */
export function friendErrorMessage(failure: FriendFailure): string {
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
