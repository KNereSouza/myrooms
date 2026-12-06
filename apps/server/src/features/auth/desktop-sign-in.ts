import { colors, fontFamily, fontSize, spacing } from '@myrooms/design-tokens';
import { DESKTOP_AUTH, signInErrorMessage } from '@myrooms/shared-types';
import type { FastifyPluginCallback } from 'fastify';

/**
 * SSO do desktop empacotado (`@better-auth/electron`, ADR 008): o app abre o navegador do sistema,
 * o login acontece lá e o navegador volta ao app por este scheme com um código de uso único
 * (PKCE). A sessão nunca passa pela URL.
 */
export const DESKTOP_SCHEME = DESKTOP_AUTH.scheme;
export const DESKTOP_CLIENT_ID = DESKTOP_AUTH.clientId;
/** Página para onde o Better Auth redireciona depois do provedor (sucesso ou erro). */
export const DESKTOP_RETURN_PATH = DESKTOP_AUTH.returnPath;
const SCRIPT_PATH = `${DESKTOP_AUTH.returnPath}.js`;

type Body = Record<string, unknown>;

/**
 * Hook `before` do `/sign-in/social`: logins iniciados pelo desktop (`client_id=electron`) voltam
 * para `DESKTOP_RETURN_PATH`, que devolve o navegador ao app. Retorna o corpo novo ou `null`.
 */
export function withDesktopReturn(
  path: string | undefined,
  query: unknown,
  body: unknown,
  baseUrl: string,
): Body | null {
  // `client_id` é o nome do parâmetro no protocolo do plugin (snake_case, não nosso).
  const { client_id: clientId } = (query ?? {}) as Record<string, unknown>;
  if (path !== '/sign-in/social' || clientId !== DESKTOP_CLIENT_ID) {
    return null;
  }
  if (typeof body !== 'object' || body === null) {
    return null;
  }
  const url = `${baseUrl}${DESKTOP_RETURN_PATH}`;
  return { ...(body as Body), callbackURL: url, errorCallbackURL: url };
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const theme = colors.dark;

/** Página de retorno: erro (vindo do servidor) ou "voltando para o app" + script. */
export function renderDesktopReturnPage(error: string | null): string {
  const status = error
    ? `<p class="danger" role="alert">&gt; ${escapeHtml(signInErrorMessage(error))}</p>
       <p>&gt; feche esta aba e tente de novo no app.</p>`
    : `<p id="status" data-scheme="${DESKTOP_SCHEME}">&gt; voltando para o myrooms..._</p>`;
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>myrooms</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center;
    background: ${theme.bg}; color: ${theme.muted}; font-family: ${fontFamily.mono};
    font-size: ${fontSize.xs}px; }
  main { display: flex; flex-direction: column; gap: ${spacing[2]}px; padding: ${spacing[6]}px; }
  h1 { color: ${theme.fg}; font-size: ${fontSize.xl}px; margin: 0 0 ${spacing[2]}px; }
  p { margin: 0; }
  .danger { color: ${theme.danger}; }
  .ok { color: ${theme.ok}; }
</style>
</head>
<body>
<main>
  <h1>myrooms</h1>
  ${status}
</main>
${error ? '' : `<script src="${SCRIPT_PATH}"></script>`}
</body>
</html>`;
}

/**
 * Script da página (arquivo externo: a CSP do helmet não aceita script inline). Lê o código de uso
 * único que o plugin Electron deixa no cookie `better-auth.electron`, apaga o cookie e abre o app.
 * O mesmo que o `ensureElectronRedirect` do `@better-auth/electron/proxy`, sem bundle.
 */
export const DESKTOP_RETURN_SCRIPT = `(() => {
  const status = document.getElementById('status');
  if (!status) return;
  const scheme = status.dataset.scheme;
  const name = 'better-auth.${DESKTOP_CLIENT_ID}=';
  const started = Date.now();
  const timer = setInterval(() => {
    const entry = document.cookie.split('; ').find((c) => c.startsWith(name));
    if (entry) {
      clearInterval(timer);
      document.cookie = name + '; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/';
      window.location.replace(scheme + ':/${DESKTOP_AUTH.callbackPath}#token=' + entry.slice(name.length));
      status.className = 'ok';
      status.textContent = '> pronto. pode fechar esta aba.';
    } else if (Date.now() - started > 10000) {
      clearInterval(timer);
      status.className = 'danger';
      status.textContent = '> não deu para voltar ao app. feche esta aba e tente de novo.';
    }
  }, 100);
})();
`;

/** `GET /auth/desktop` (página) e `GET /auth/desktop.js` (script). */
export const desktopSignInRoutes: FastifyPluginCallback = (app, _opts, done) => {
  app.get<{ Querystring: { error?: string } }>(DESKTOP_RETURN_PATH, (request, reply) => {
    const error = typeof request.query.error === 'string' ? request.query.error.slice(0, 64) : null;
    return reply
      .header('cache-control', 'no-store')
      .type('text/html; charset=utf-8')
      .send(renderDesktopReturnPage(error));
  });
  app.get(SCRIPT_PATH, (_request, reply) =>
    reply.type('text/javascript; charset=utf-8').send(DESKTOP_RETURN_SCRIPT),
  );
  done();
};
