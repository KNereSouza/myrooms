/**
 * Qual tela a porta de entrada (`AuthGate`) mostra. Única para desktop, mobile e admin: a decisão é
 * pura, para ser testada sem renderizar nada.
 *
 * - `intro`: intro de marca; segue sozinha quando a sessão carrega.
 * - `sign-in`: sem sessão → login/registro por SSO.
 * - `forbidden`: só admin (painel web) — sessão sem `role=admin`.
 * - `passphrase-setup`: sessão sem cofre E2EE → criar a frase-senha.
 * - `unlock`: cofre existe, mas a chave privada não está em memória → pedir a frase-senha.
 * - `ready`: tudo pronto, mostra o app.
 */
export type AuthStep = 'intro' | 'sign-in' | 'forbidden' | 'passphrase-setup' | 'unlock' | 'ready';

export interface AuthStepInput {
  introDone: boolean;
  user: { publicKey?: string | null | undefined; role?: string | null | undefined } | null;
  /** `true` com a chave privada em memória. Ignorado quando `requireAdmin`. */
  unlocked: boolean;
  /** Painel admin: não usa E2EE, exige `role=admin`. */
  requireAdmin?: boolean;
}

export function resolveAuthStep({
  introDone,
  user,
  unlocked,
  requireAdmin = false,
}: AuthStepInput): AuthStep {
  if (!introDone) {
    return 'intro';
  }
  if (!user) {
    return 'sign-in';
  }
  if (requireAdmin) {
    return user.role === 'admin' ? 'ready' : 'forbidden';
  }
  if (!user.publicKey) {
    return 'passphrase-setup';
  }
  return unlocked ? 'ready' : 'unlock';
}
