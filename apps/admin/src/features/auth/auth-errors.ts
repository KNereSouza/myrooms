/** Converte o `?error=` do callback OAuth do Better Auth numa mensagem da marca. */
export function signInErrorMessage(code: string): string {
  const normalized = code.toLowerCase();
  if (normalized.includes('not_allowed') || normalized.includes('create_user')) {
    return 'este e-mail não foi convidado. peça acesso a um admin.';
  }
  if (normalized.includes('access_denied')) return 'login cancelado.';
  return `não foi possível entrar (${normalized}).`;
}
