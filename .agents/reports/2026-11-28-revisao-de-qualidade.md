# Revisão de qualidade do repositório — 2026-11-28

Feita antes das features pesadas da v0.1. Decisões de ferramentas em [ADR 006](../ADR/006-quality-gates.md).

## Como a análise foi feita

1. Leitura do server (rotas, WS, auth, middleware), do processo main do Electron e dos fluxos de
   auth dos três clientes.
2. Pesquisa de práticas atuais: checklist de segurança do Electron (docs oficiais), OWASP WebSocket
   Security Cheat Sheet (CSWSH), docs de rate limit do Better Auth, dependency-cruiser + knip para
   fronteiras e código morto.
3. Ferramentas: Biome com regras estritas, dependency-cruiser, knip, cobertura v8.

## Achados e correções

| #  | Gravidade | Achado                                                                 | Status |
| -- | --------- | ---------------------------------------------------------------------- | ------ |
| S1 | alta      | WebSocket sem validação de `Origin` (CSWSH) e sem barrar banidos        | ✅ `isAllowedWsOrigin` + checagem de `banned`, com testes |
| S2 | alta      | `POST /api/users/me/keys` chamada pelos 3 clientes **não existia**      | ✅ feature `users` (grava uma vez, 409 se já existir), com testes |
| S3 | média     | Sem tratador global de erros (formato inconsistente, risco de vazar detalhes) | ✅ `errorHandlers` + `HttpError`; 404 e 500 padronizados |
| S4 | média     | Sem cabeçalhos de segurança e sem limite de requisições                 | ✅ `@fastify/helmet`, `@fastify/rate-limit` (Valkey), limitador do Better Auth |
| S5 | média     | `trustProxy: true` fixo (IP forjável)                                   | ✅ `TRUST_PROXY` (padrão `false`) |
| S6 | baixa     | Plugins Fastify sem tipo; guards acoplados ao Better Auth              | ✅ `FastifyPluginCallback/Async`; `SessionResolver` injetável |
| S7 | —         | Nenhum teste de rota                                                   | ✅ `app.spec.ts` com `app.inject` |
| D1 | alta      | `shell.openExternal` com qualquer URL                                   | ✅ só `http(s)` |
| D2 | alta      | Navegação da janela para qualquer origem                               | ✅ `will-navigate` restrito; `<webview>` bloqueado |
| D3 | média     | Sem handler de permissões (Electron aprova tudo por padrão)            | ✅ só mídia/captura/fullscreen/clipboard, só para o app |
| D4 | média     | IPC sem validar remetente nem argumentos                               | ✅ `assertTrustedSender` + Zod |
| D5 | média     | Fuses do Electron não configurados (`RunAsNode` ligado)                 | ✅ `electronFuses` no electron-builder |
| C1 | baixa     | Mensagens de erro de auth copiadas em 3 apps                           | ✅ `signInErrorMessage`/`keysErrorMessage` em `shared-types` |
| Q1 | média     | Promises sem tratamento (`void` sem `.catch`) no WS                     | ✅ `.catch` com log |
| Q2 | baixa     | Dependências mortas (`vitest` na raiz, `@vitejs/plugin-react` no ui, tokens no mobile) | ✅ removidas |
| Q3 | baixa     | `pnpm --filter @myrooms/mobile doctor` chamava binário não instalado    | ✅ `pnpm dlx expo-doctor` |
| Q4 | baixa     | Exports públicos sem uso (`getPresence`, `WS_CLOSE`...)                 | ✅ removidos |
| Q5 | baixa     | Cor de fundo da janela Electron fora do token (`#09090b`)               | ✅ `colors.dark.bg` |

## Controles adicionados

Ver a tabela "Portões de qualidade" em [`testing-workflow.md`](../rules/testing-workflow.md).
Resumo: lint + typecheck **a cada edição do agente** (~0,4 s), Biome estrito, fronteiras da
arquitetura (`pnpm arch`), código morto (`pnpm knip`), cobertura do `crypto-core` ≥ 90%,
Conventional Commits e CI.

## Números (fim da revisão)

- Lint: 0 violações (245 arquivos) com as regras estritas.
- Testes (72): server 20, design-tokens 16, crypto-core 13, ui 8, shared-types 6, desktop 4
  (política de segurança), ui-native 3, media-core 2.
- Cobertura `crypto-core`: 97% linhas, 100% funções, 81% branches.
- Arquitetura: 0 violações (197 módulos, 360 dependências).
- knip: 0 achados (com esqueletos e dependências planejadas declarados).

## Pendências (não bloqueiam; próximas tarefas)

1. **Aviso de render concorrente no `AuthGate` do mobile (Android):** React se recupera, mas a causa
   não foi isolada. Reproduzido em 2026-12-05: aparece uma vez, na primeira renderização, com o stack
   só em `AuthGate` (build minificado esconde o erro original). Suspeita, não confirmada: o store de
   sessão do Better Auth atualizando durante o render enquanto o `SecureStore` carrega. Para isolar:
   build de desenvolvimento com Metro (stack completo).
2. ~~**Splash do iOS**~~ resolvida: era prebuild sem `--clean`; verificada no simulador.
3. **SSO no desktop empacotado:** hoje redireciona a própria janela (funciona em dev). Empacotado,
   o certo é abrir o navegador do sistema e voltar por deep link (`myrooms://`).
4. **`use-social-sign-in` duplicado** entre desktop e admin (web). Pequeno; extrair se crescer.
5. **Regras de projeto do Biome** (`noFloatingPromises` etc.) estão em `nursery`; acompanhar nas
   atualizações.
6. **Cobertura** só tem threshold no `crypto-core`; estender ao server quando as features entrarem.
7. **dependency-cruiser com parser SWC (obsoleto):** trocar para `parser: 'tsc'` quando o
   TypeScript 7.1 for estável (hoje só beta) e remover `@swc/core`.
8. ~~**Sem testes nos apps `mobile` e `admin`:**~~ resolvida (`resolveAuthStep` em shared-types): a lógica de auth deles (porta de entrada, envio de
   chaves) não tem teste. Extrair o que é lógica pura e testar com Vitest.

## Ajuste pós-revisão

O primeiro `git push` mostrou o lint de cada pacote levando ~19 s: com as regras de projeto do Biome,
cada `biome check` de pacote indexava o repo inteiro, 10 vezes em paralelo. O lint passou a rodar
uma vez só, na raiz (~2 s); os pacotes perderam o script `lint`.
