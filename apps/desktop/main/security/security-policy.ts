/**
 * Política de segurança do processo main (checklist oficial do Electron), em funções puras
 * para serem testadas sem Electron. Aplicada por `security.ts`.
 */

/** Origens OAuth para as quais a janela pode navegar durante o SSO (redirecionamento). */
export const OAUTH_ORIGINS = ['https://accounts.google.com', 'https://github.com'] as const;

/** Permissões que o renderer pode receber (chamadas e compartilhamento de tela). */
export const ALLOWED_PERMISSIONS = new Set([
  'media',
  'display-capture',
  'fullscreen',
  'clipboard-sanitized-write',
]);

export interface PolicyContext {
  /** URL do renderer em dev (`ELECTRON_RENDERER_URL`); `undefined` quando empacotado. */
  devRendererUrl?: string | undefined;
  /** URL da API (origem do Better Auth). */
  apiUrl: string;
}

function parse(url: string): URL | null {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

/** O conteúdo é o próprio app (renderer local ou servidor de dev)? */
export function isAppUrl(url: string, ctx: PolicyContext): boolean {
  const u = parse(url);
  if (!u) {
    return false;
  }
  if (u.protocol === 'file:') {
    return u.pathname.endsWith('/renderer/index.html');
  }
  const dev = ctx.devRendererUrl ? parse(ctx.devRendererUrl) : null;
  return dev !== null && u.origin === dev.origin;
}

/** A janela principal só navega para o app, a API e os provedores OAuth. */
export function isAllowedNavigation(url: string, ctx: PolicyContext): boolean {
  if (isAppUrl(url, ctx)) {
    return true;
  }
  const u = parse(url);
  if (!u) {
    return false;
  }
  const api = parse(ctx.apiUrl);
  if (api && u.origin === api.origin) {
    return true;
  }
  return (OAUTH_ORIGINS as readonly string[]).includes(u.origin);
}

/** Só links web viram `shell.openExternal` (nunca `file:`, `smb:`, esquemas customizados...). */
export function isSafeExternalUrl(url: string): boolean {
  const u = parse(url);
  return u !== null && (u.protocol === 'https:' || u.protocol === 'http:');
}

/** Permissão pedida pelo renderer: só as da lista e só vindas do próprio app. */
export function isAllowedPermission(
  permission: string,
  requestingUrl: string,
  ctx: PolicyContext,
): boolean {
  return ALLOWED_PERMISSIONS.has(permission) && isAppUrl(requestingUrl, ctx);
}
