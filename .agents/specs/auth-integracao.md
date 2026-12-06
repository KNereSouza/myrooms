# Spec: Better Auth de ponta a ponta (testes de integração)

> Status: **implementada** (fases 0 a 6). Resultado em `ADR/009-estrategia-de-testes.md`. Segue `.agents/rules/testing-workflow.md` (TDD
> estrito) e `_template-feature.md`. Contexto: ADR 009 listou o Better Auth como a maior lacuna de
> cobertura do server.

## Objetivo

Provar, contra Postgres real e o Better Auth real, as regras que protegem o acesso: **só e-mail
convidado cria conta**, a sessão nasce, vale e morre como o contrato diz, e ninguém escala
privilégio pelo cadastro. Hoje as rotas protegidas são testadas com uma sessão simulada, e
`auth.ts` e `auth/routes.ts` têm 33% e 20% de cobertura.

Não muda comportamento de produção. Qualquer divergência que os testes revelarem vira bug
corrigido no mesmo ciclo (como o do WebSocket no ADR 009), com o teste vermelho antes.

## Estado atual (o que existe e será caracterizado)

- `createAuth(db, env)` monta: SSO Google/GitHub, plugin `admin`, `expo`, `electron`, hook
  `databaseHooks.user.create.before` (allowlist), hook `before` (retorno do desktop), limitador
  próprio e campos E2EE com `input: false` / `returned: false`.
- `authRoutes` converte Fastify ⇄ Fetch para `GET|POST /api/auth/*`.
- `betterAuthSessionResolver` lê a sessão do cookie para as rotas protegidas.

## Como testar sem Google/GitHub (decisão técnica)

Três mecanismos, usados em camadas:

| # | Mecanismo | Serve para | Fidelidade |
| - | --------- | ---------- | ---------- |
| A | **`testUtils` do Better Auth** (`ctx.test.createUser/saveUser/getAuthHeaders`), só numa instância de teste | sessão real (cookie assinado, linha em `sessions`) para provar o ciclo de vida da sessão e as rotas protegidas | alta; `saveUser` **passa** pelo hook de allowlist (confirmado na Fase 0), então o e-mail precisa estar convidado |
| B | **Login por `idToken`** (`POST /api/auth/sign-in/social` com `idToken`) com `verifyIdToken`/`getUserInfo` do provedor substituídos no teste | cadastro **de verdade** (passa pelo hook de allowlist, cria conta, sessão e vínculo) | alta, sem rede |
| C | **IdP OAuth falso** (servidor HTTP local) para o fluxo de redirect completo | só o que A e B não alcançam (state, callback, `?error=`) | máxima, custa mais |

**Recomendação:** A + B nas fases 1 a 4; C só na Fase 5 e só se sobrar lacuna.
**Resultado do spike (Fase 0, Better Auth 1.7.29): A e B funcionam** com a nossa configuração
(`pg`, plugins `admin`/`expo`/`electron`).
- A: `ctx.test.createUser/saveUser/getAuthHeaders` dão cookie assinado e linha em `sessions`; o
  resolvedor real aceita. O hook da allowlist **vale** em `saveUser`.
- B: `POST /api/auth/sign-in/social` com `idToken` cadastra pela rota real. Para rodar sem rede,
  o harness substitui `verifyIdToken` e `getUserInfo` do Google (o "token" é um JSON com a conta).
- Nenhum plugin do projeto atrapalhou. O mecanismo C (IdP falso) segue só como reserva.

**Costura mínima no código** (sem mudar comportamento): `createAuth(db, env, options?)` com
`options.plugins` (só o harness passa `testUtils()`) e `options.googleOverrides` (só o harness
passa); `buildApp` repassa por `authOptions`. Em produção as duas ficam vazias. Nada de `if (NODE_ENV === 'test')` espalhado.

## Comportamento (a spec)

Cada linha vira pelo menos um teste de integração (`auth.int.spec.ts`, salvo indicação).

### Cadastro e allowlist (mecanismo B)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 1 | e-mail em `allowed_emails` com role `user` | login social (idToken) | cria usuário com role `user`, cria conta vinculada e devolve cookie de sessão |
| 2 | e-mail em `allowed_emails` com role `admin` | primeiro login | usuário nasce com role `admin` |
| 3 | e-mail com maiúsculas no IdP | login | casa com a allowlist normalizada (`Ana@X.com` = `ana@x.com`); conta gravada em minúsculas. *Espaços nas pontas não são tratados: o Better Auth só põe em minúsculas, e Google/GitHub não devolvem e-mail com espaços (decisão da Fase 1)* |
| 4 | e-mail **fora** da allowlist | login | recusado, **nenhuma** linha em `users`, `accounts` ou `sessions`. Fluxo de redirect (web, mobile, desktop): `302` de volta ao app com `?error=unable_to_create_user`. *Corrigido na Fase 5b: o hook lançava `APIError`, que o Better Auth repassa como `403` cru; agora lança o erro de domínio, que ele converte no redirecionamento* |
| 5 | conta existente e e-mail **removido** da allowlist depois | novo login | continua entrando (a allowlist só controla a criação, `api.md`) |
| 6 | conta existente | novo login com role diferente na allowlist | role da conta **não muda** (o role vem da allowlist só na criação) |
| 7 | conta criada por Google | login com GitHub, mesmo e-mail | vincula à mesma conta (`trustedProviders`); mesmo `user.id`. *Adiada para a Fase 5: o GitHub não tem login por idToken, então exige o IdP falso (mecanismo C)* |
| 8 | `INITIAL_ADMIN_EMAIL` semeado | primeiro login desse e-mail | usuário nasce `admin` (integra `seedInitialAdmin` + login) |

### Segurança do cadastro

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 9 | corpo/claims tentando definir `role: 'admin'` ou `publicKey` | cadastro | ignorado (`input: false`); role vem só da allowlist, chaves só de `POST /api/users/me/keys` |
| 10 | usuário com cofre gravado | `GET /api/auth/get-session` | **não** devolve `encryptedPrivateKey`, `keySalt` nem `keyParams` (`returned: false`); devolve `publicKey` |
| 11 | `callbackURL` fora de `trustedOrigins`; ou `Origin` estranha **com cookie de sessão** | `sign-in/social` / `sign-out` | `403`, sem sessão nova e sem derrubar a existente. *Sem cookie o Better Auth não valida a `Origin`; no navegador quem barra é o CORS (preflight de origem estranha não é autorizado). Descoberto na Fase 2: o Better Auth **desliga** a checagem de origem em ambiente de teste, então `createAuth` agora fixa `disableOriginCheck: false`* |
| 12 | `Origin` do mobile (`myrooms://`) e do desktop (`<scheme>:/`) | `sign-in/social` | aceita |

### Sessão (mecanismo A, com B onde couber)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 13 | sem cookie | `GET /api/auth/get-session` | `200` com `null` |
| 14 | cookie válido | `get-session` | sessão com `user` (id, email, role) |
| 15 | cookie adulterado ou de outra instância (segredo diferente) | `get-session` e `GET /api/users/me` | `null` / `401` |
| 16 | sessão válida | `GET /api/users/me` e `GET /api/admin/allowlist` com o **resolvedor real** | `200` / `200` para admin, `403` para `user` |
| 17 | sessão válida | `POST /api/auth/sign-out` | `200`; a linha some de `sessions`; `get-session` e `/api/users/me` passam a `401`; o cookie é limpo |
| 18 | sessão expirada (linha com `expires_at` no passado) | qualquer rota protegida | `401` |
| 19 | usuário banido pelo admin (`/api/auth/admin/ban-user`) | rota protegida com a sessão antiga | `401`: o Better Auth **revoga as sessões** ao banir (decisão D2 = sim). Defesa em profundidade: se uma sessão sobreviver ao banimento (banido direto no banco), o guard do app responde `403 BANNED` |
| 20 | usuário banido | novo login | recusado pelo plugin admin |
| 21 | usuário `user` | `POST /api/auth/admin/*` | `403` (só `admin`) |

### Adaptador HTTP (`authRoutes`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 22 | resposta do Better Auth com mais de um `Set-Cookie` | qualquer rota de auth | todos os cookies chegam ao cliente (nenhum perdido) |
| 23 | resposta do Better Auth com corpo vazio / redirect `302` | callback | status, `location` preservados e corpo **realmente vazio** (o adaptador devolvia o texto `"null"`; corrigido na Fase 4a) |
| 24 | método `PUT`/`DELETE` em `/api/auth/*` | requisição | `404` (só `GET` e `POST` montados) |
| 25 | corpo JSON grande demais (> 1 MiB) | `sign-in/social` | `413` (limite do app) |

### Desktop e mobile (Fase 4)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 26 | `?client_id=electron` em `sign-in/social` | requisição | `callbackURL` e `errorCallbackURL` viram `/auth/desktop` (hook `withDesktopReturn`); sem `client_id`, intocados |
| 27 | código de uso único válido + PKCE | `POST /api/auth/electron/token` | devolve sessão, usuário e cookie válidos; o **segundo uso** do código, `state` diferente, código vencido, sessão de origem encerrada e código inventado são recusados; **verifier errado** é recusado (400) e **queima o código** (a tentativa seguinte, mesmo certa, dá 404) |
| 28 | requisição do app mobile (sem `Origin`, com `expo-origin`) | `sign-out` com cookie | `expo-origin: myrooms://` é aceito (o plugin Expo copia para `Origin`); um `expo-origin` estranho recebe `403`. O repasse do cookie no redirect do callback (`?cookie=`) foi coberto na Fase 5b |

### Limite de taxa (Fase 5)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 29 | limitador ligado (`NODE_ENV` diferente de `test`) | 11 chamadas a `sign-in/social` em 1 minuto | as 10 primeiras passam e a 11ª responde `429` com `Retry-After` (`signInErrorMessage` já traduz) |
| 30 | limitador ligado | `/health` e `/api/auth/*` | fora do limite global (`RATE_LIMIT_EXEMPT`) |

## Contrato

- Rotas: nenhuma nova. `api.md` ganha a nota "o role vem só da allowlist na criação da conta;
  remover o e-mail não afeta contas existentes" se a linha 6 revelar que isso não estava escrito
  com essa precisão.
- Schemas compartilhados: nenhum.
- Schema de banco: nenhuma migration prevista.
- E2EE: nenhum impacto (a linha 10 **prova** que o cofre não vaza pela sessão).
- Código de produção: só a costura `options` de `createAuth` (Fase 0).

## Plano faseado (TDD)

Cada fase: teste primeiro e **visto falhando pelo motivo certo**, mínimo para passar, refatora,
`pnpm quality` verde, commit. PRs pequenos: uma ou duas fases por PR.

| Fase | Entrega | Testes escritos primeiro | Camada |
| ---- | ------- | ------------------------ | ------ |
| 0 ✅ | **Spike + costura**: `createAuth(db, env, options?)`; `startTestApp({ auth: 'real' })` com `testUtils`; provar A e B funcionando; registrar o resultado nesta spec | teste de fumaça: criar usuário e ler a sessão pelo resolvedor real (linhas 14 e 16, uma por mecanismo) | integração |
| 1 ✅ | **Cadastro e allowlist**: linhas 1 a 6 e 8 (a 7 foi para a Fase 5) | `auth-signup.int.spec.ts` | integração |
| 2 ✅ | **Segurança do cadastro**: linhas 9 a 12 (PRs 2a, 2b e 2c) | `auth-security.int.spec.ts` | integração |
| 3 ✅ | **Sessão e banimento**: linhas 13 a 21 (PRs 3a e 3b) | `auth-session.int.spec.ts` | integração |
| 4 ✅ | **Adaptador HTTP** (22 a 25) e **desktop/mobile** (26 a 28), PRs 4a e 4b | `auth-routes.int.spec.ts`, `auth-desktop.int.spec.ts` | integração |
| 5 ✅ | **Limite de taxa** (29 e 30, PR 5a) e **fluxo OAuth de redirect com GitHub falso** (mecanismo C): vínculo Google/GitHub, `?error=`, `state`, retorno do desktop e `?cookie=` do mobile (PR 5b) | `auth-rate-limit.int.spec.ts` | integração |
| 6 ✅ | **Fechamento**: subir o piso do server (de 85/68 para 90/75), `testing-workflow.md` e ADR 009 atualizados, spec marcada como implementada | piso de cobertura | CI |

## Fora de escopo

- Login real com Google/GitHub (rede e contas de terceiros): verificação manual, como na Fase 0.
- Frontend (telas de login/desbloqueio): já cobertas pelo Storybook e por `resolveAuthStep`.
- Mudar o comportamento da allowlist ou das regras de role.
- E2EE de mensagens e salas (fases futuras).

## Riscos e decisões em aberto

| # | Risco / decisão | Mitigação / recomendação |
| - | --------------- | ------------------------ |
| R1 | `testUtils` ou `verifyIdToken` podem não existir na versão instalada ou não cobrir `electron`/`expo` | Spike da Fase 0 antes de qualquer outra coisa; se falhar, mecanismo C vira o principal |
| R2 | Testar internals do Better Auth acopla o teste à versão | Afirmar só comportamento HTTP e linhas no banco, nunca estruturas internas; um teste por contrato |
| R3 | A costura `options` poderia vazar `testUtils` para produção | `options` só é preenchido por `testing/`; teste unitário garante que `index.ts` não passa `options` |
| R4 | Linhas 6 e 19 dependem de como o Better Auth trata role e sessão de banido | Caracterizar primeiro; se divergir do desejado, **decidir antes** de corrigir (pode ser decisão de produto) |
| D1 | Linha 6: o role deve acompanhar a allowlist em logins seguintes (promoção/rebaixamento)? | Recomendação: **não**; mudança de role é ação explícita do admin (plugin admin) |
| D2 | Banir deve revogar todas as sessões na hora? | Recomendação: sim (linha 19 exige `403 BANNED` mesmo com sessão antiga) |

## Critérios de aceite

- [x] Todas as linhas da tabela têm teste.
- [x] `auth.ts` 100% e `auth/routes.ts` 100% de linhas; server 94,6% de linhas e 89,5% de branches, com o piso subido para 94/89.
- [x] Nenhuma mudança de comportamento de produção além das correções que os testes justificaram (cada uma com teste vermelho antes): WS, adaptador `"null"`, redirect de e-mail não convidado, `disableOriginCheck` explícito e redação do logger.
- [x] `api.md`, `testing-workflow.md` e ADR 009 atualizados; `pnpm quality` verde no CI.
