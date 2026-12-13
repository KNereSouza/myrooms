import { electronClient } from '@better-auth/electron/client';
import { DESKTOP_AUTH } from '@myrooms/shared-types';
import { type BetterAuthClientPlugin, createAuthClient } from 'better-auth/client';
import type { SessionUser } from '../bridge-types';
import { mainEnv } from '../env';
import { fileStorage } from './auth-storage';

/** Campos do usuário do Better Auth que lemos (o resto, inclusive o cofre, não passa daqui). */
interface RawUser {
  id: string;
  name: string;
  email: string;
  image?: string | null | undefined;
  role?: unknown;
  publicKey?: unknown;
}

function sanitizeUser(user: RawUser): SessionUser {
  const text = (value: unknown): string | null => (typeof value === 'string' ? value : null);
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    image: text(user.image),
    role: text(user.role),
    publicKey: text(user.publicKey),
  };
}

/** O que usamos do cliente: registrar o deep link/IPC e ler o cookie da sessão (só no main). */
interface DesktopAuthClient {
  /** Com configuração, cada parte do plugin só liga se for `true` (ver `index.ts`). */
  setupMain(config?: { csp?: boolean; scheme?: boolean; bridges?: boolean }): void;
  getCookie(): string;
}

const electronPlugin = electronClient({
  // Sempre abrimos com `provider` (vai direto ao Google/GitHub); a URL só é usada sem provedor.
  signInURL: `${mainEnv.VITE_API_URL}${DESKTOP_AUTH.returnPath}`,
  protocol: DESKTOP_AUTH.scheme,
  callbackPath: DESKTOP_AUTH.callbackPath,
  clientID: DESKTOP_AUTH.clientId,
  channelPrefix: DESKTOP_AUTH.channelPrefix,
  storage: fileStorage(),
  // O tipo do plugin exige o usuário completo de volta; entregamos o recorte (`SessionUser`).
  sanitizeUser: sanitizeUser as never,
  // O app ainda não mostra avatar; menos superfície (e a CSP do renderer não precisa do scheme).
  userImageProxy: { enabled: false },
});

/**
 * Cliente de auth do **processo main** (`@better-auth/electron`, ADR 008): abre o navegador do
 * sistema, troca o código do deep link por sessão (PKCE) e guarda o cookie cifrado. O renderer
 * nunca vê o cookie nem o cliente — só as pontes IPC.
 *
 * O cast existe porque os tipos do plugin não passam em `exactOptionalPropertyTypes` (campo
 * `duplex` do fetch); o formato em runtime é o do plugin.
 */
export const authClient = createAuthClient({
  baseURL: mainEnv.VITE_API_URL,
  basePath: '/api/auth',
  plugins: [electronPlugin as unknown as BetterAuthClientPlugin],
}) as unknown as DesktopAuthClient;
