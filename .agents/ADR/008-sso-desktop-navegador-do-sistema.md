# ADR 008 — SSO do desktop pelo navegador do sistema (`@better-auth/electron`)

- **Status:** Aceito
- **Data:** 2026-12-05

## Contexto

O SSO do desktop funcionava só em dev: o renderer navegava a própria janela até o Google/GitHub e
voltava para `http://localhost:5173`. Empacotado, o renderer roda em `file://` e não há para onde
voltar; além disso, o Google bloqueia login em janelas embutidas (webviews). O login precisa
acontecer no **navegador do sistema** e devolver a sessão ao app.

## Decisão

Usar o plugin oficial **`@better-auth/electron`**, no servidor e no processo **main**:

1. O renderer chama `window.requestAuth({ provider })`. O main abre
   `GET /api/auth/electron/init-oauth-proxy` no navegador, com `client_id`, `state` e o
   `code_challenge` (PKCE).
2. O login acontece no Google/GitHub. Para logins do desktop, um hook `before` do servidor fixa o
   retorno em `GET /auth/desktop` (nunca um destino vindo da requisição).
3. O servidor grava um **código de uso único** (32 caracteres, 5 minutos) amarrado ao
   `code_challenge`. A página `/auth/desktop` lê o código do cookie e abre o app pelo deep link
   `dev.myrooms.desktop://auth/callback#token=<código>`.
4. O main troca o código por sessão em `POST /api/auth/electron/token`, provando o `code_verifier`
   que só ele tem. A URL nunca carrega a sessão.
5. O cookie da sessão fica **só no main**, cifrado com o `safeStorage` do sistema (Keychain no
   macOS). O renderer não vê cookie nem token: recebe o usuário (`SessionUser`, sem o cofre) pelas
   pontes do plugin e chama a API por IPC (`users:me`, `users:upload-keys`), validado nos mesmos
   schemas do servidor.
6. O scheme `dev.myrooms.desktop` (mesmo `appId`, notação de domínio reverso) fica em
   `DESKTOP_AUTH` (`@myrooms/shared-types`), em `electron-builder.yml` (`protocols`) e no
   `trustedOrigins` do servidor (`dev.myrooms.desktop:/`).

## Alternativa descartada

Reaproveitar o plugin `expo` do mobile (sessão devolvida no próprio deep link). Menor, mas
qualquer app que registre o mesmo scheme no Mac capturaria a sessão. O código de uso único com PKCE
resolve isso: interceptar o deep link não basta sem o `code_verifier`.

## Consequências

- ✅ Funciona empacotado, sem login em janela embutida, e a sessão sai do alcance do renderer.
- ✅ `Better Auth` cuida de PKCE, expiração e uso único do código.
- ⚠️ O bundle do main e do preload passa a incluir `better-auth` (dependências ficam em
  `devDependencies` de propósito: o app empacotado não leva `node_modules`).
- ⚠️ Os tipos do plugin não passam em `exactOptionalPropertyTypes`; há um cast isolado em
  `apps/desktop/main/auth.ts`.
- ⚠️ A URL da API do app empacotado vem de `VITE_API_URL` no processo main; para distribuir, definir
  a URL de produção em tempo de build (Fase 5).
- ⚠️ Com `safeStorage` indisponível (Linux sem keyring), a sessão fica só em memória e se perde ao
  fechar o app.
