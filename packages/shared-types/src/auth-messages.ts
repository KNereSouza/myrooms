/**
 * Mensagens (voz da marca) para os códigos de erro de autenticação e de chaves E2EE.
 * Únicas para todos os clientes — desktop, admin e mobile.
 */

/** Converte o `?error=` do callback OAuth do Better Auth (ou um `code` de erro) em mensagem. */
export function signInErrorMessage(code: string): string {
  const normalized = code.toLowerCase();
  if (normalized.includes('not_allowed') || normalized.includes('create_user')) {
    return 'este e-mail não foi convidado. peça acesso a um admin.';
  }
  if (normalized.includes('access_denied')) {
    return 'login cancelado.';
  }
  if (normalized.includes('too_many') || normalized === '429') {
    return 'muitas tentativas. espere um minuto e tente de novo.';
  }
  return `não foi possível entrar (${normalized}).`;
}

/** Mensagem para a falha ao enviar as chaves (`POST /api/users/me/keys`), pelo status HTTP. */
export function keysErrorMessage(status: number | null): string {
  if (status === 404) {
    return 'o servidor ainda não aceita chaves. atualize o servidor.';
  }
  if (status === 409) {
    return 'esta conta já tem chaves. desbloqueie com o seu pin.';
  }
  if (status === 401 || status === 403) {
    return 'sua sessão expirou. entre de novo.';
  }
  return 'não foi possível salvar suas chaves. tente de novo.';
}
