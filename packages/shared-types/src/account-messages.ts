import type { FriendFailure } from './friends-messages';

/** Falha de uma chamada de conta (sessões, cofre): o `code` do corpo de erro e o status. */
export type AccountFailure = FriendFailure;

const BY_CODE: Record<string, string> = {
  CANNOT_REVOKE_CURRENT: 'essa é a sessão deste aparelho. para sair, use sair.',
  NOT_FOUND: 'essa sessão não existe mais.',
  VAULT_CHANGED: 'a frase-senha foi trocada em outro aparelho. desbloqueie de novo com a nova.',
  KEYS_NOT_SET: 'você ainda não criou a frase-senha.',
  INVALID_KEYS: 'a nova frase-senha não foi aceita. tente de novo.',
  VALIDATION_ERROR: 'a nova frase-senha não foi aceita. tente de novo.',
  RATE_LIMITED: 'muitas tentativas. espere um minuto.',
};

/**
 * Mensagem (voz da marca) para uma falha em `/api/account` ou na troca do cofre. O `code` vem antes
 * do status: o mesmo 409 vale `CANNOT_REVOKE_CURRENT` e `VAULT_CHANGED`. Única para todos os clientes.
 */
export function accountErrorMessage(failure: AccountFailure): string {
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
  if (failure.status === null) {
    return 'sem conexão com o servidor. tente de novo.';
  }
  return 'não foi possível agora. tente de novo.';
}
