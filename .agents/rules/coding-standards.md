# Regra: Padrões de Código

> Status: **obrigatória** · Aplicada por: `biome.json`, `packages/config/tsconfig.base.json`, lefthook, hooks de agente

## TypeScript

- `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride` ligados (não desative por arquivo).
- **`any` é proibido** (`noExplicitAny: error`). Use `unknown` + narrowing/Zod. `as` só com comentário justificando.
- Sem `@ts-ignore`; `@ts-expect-error` apenas com motivo e link para issue.
- `import type` para imports só de tipo (`useImportType`, `verbatimModuleSyntax`).
- Prefira `const`, funções puras, early return. Sem `enum` do TS — use union de literais ou `z.enum`.
- Com `exactOptionalPropertyTypes`, propriedades opcionais que podem receber `undefined` explicitamente devem ser tipadas `prop?: T | undefined`, ou use spread condicional: `...(x ? { x } : {})`.

## Regras de lint estritas (Biome)

Além do preset `recommended`, estas regras são **erro** (`biome.json`):

| Regra                              | Por quê                                                        |
| ---------------------------------- | -------------------------------------------------------------- |
| `noExplicitAny`                    | Tipos reais; use `unknown` + Zod/narrowing                      |
| `noFloatingPromises` / `noMisusedPromises` | Promise esquecida = erro engolido. Use `await`, ou `void p.catch(log)` quando for proposital |
| `noNonNullAssertion`               | `!` esconde `undefined`; trate o caso ou use um helper que lança (`sessionUserId`) |
| `noImportCycles`                   | Ciclos quebram o isolamento das features                        |
| `noUndeclaredDependencies`         | Em monorepo pnpm, importar pacote não declarado funciona por acaso e quebra no build |
| `noShadow`, `noParameterAssign`    | Legibilidade e bugs sutis                                       |
| `noExcessiveCognitiveComplexity` (máx. 15) | Divida funções grandes em helpers nomeados              |
| `useAwait`, `noEmptyBlockStatements`, `noEvolvingTypes`, `useExhaustiveDependencies` | Código morto ou enganoso |
| `noConsole` (server)               | Server usa `pino`                                               |

Exceções só por arquivo e com comentário `// biome-ignore <regra>: <motivo>`.

## Server (Fastify)

- **Plugins tipados:** `FastifyPluginCallback<Opts>` (com `done()`) quando o plugin não tem `await`;
  `FastifyPluginAsync<Opts>` quando tem. Nunca uma função solta sem tipo.
- **Erros esperados:** lance `HttpError(status, CODE, mensagem?, details?)` (`shared/http`). O
  `errorHandlers` converte para `{ error: { code, message, details? } }`; erros inesperados viram
  `500 INTERNAL_ERROR` sem vazar detalhes.
- **Sessão injetável:** rotas e WS recebem um `SessionResolver` (padrão: Better Auth). Nos testes,
  passe um resolvedor falso: nada de banco para testar autorização.
- **Rota nova = linha nova em `.agents/specs/api.md`** no mesmo commit.

## Validação (Zod)

Toda **entrada externa** é validada com Zod antes de ser usada:

| Fonte                   | Onde fica o schema                                  |
| ----------------------- | --------------------------------------------------- |
| Body/query/params HTTP  | `packages/shared-types` (compartilhado com clientes) |
| Eventos WebSocket       | `packages/shared-types/src/ws-events.ts`            |
| Variáveis de ambiente   | `apps/server/src/shared/env.ts` (`loadEnv`)         |
| Webhooks (LiveKit)      | na feature, validados após verificar assinatura     |
| Respostas de APIs externas | na feature que consome                           |

Tipos de DTO são **inferidos** (`z.infer`), nunca duplicados à mão.

## Erros

- Server: lance erros tipados da feature (`class XError extends Error`) e converta para HTTP no plugin da feature. Resposta de erro padrão: `{ error: { code, message, details? } }` (`apiErrorSchema`).
- Nunca vaze stack trace, SQL ou detalhes de criptografia para o cliente.
- Nunca engula erro em `catch {}` sem log ou comentário justificando.
- Promises soltas devem ser explicitamente marcadas com `void` e ter tratamento de erro.

## Logging

- **Server: `pino` apenas** (`app.log` / `request.log` / `createLogger`). `console.*` é erro de lint no server.
- Clientes: `console.warn`/`console.error` permitidos; `console.log` não.
- Logs estruturados: `log.info({ roomId, userId }, 'mensagem')`. **Nunca** logue ciphertext, chaves, tokens, cookies ou PIN (há `redact` no logger, mas não dependa só dele).

## Nomenclatura

| Item                          | Convenção        | Exemplo                         |
| ----------------------------- | ---------------- | ------------------------------- |
| Arquivos e pastas             | `kebab-case`     | `friend-request-service.ts`     |
| Componentes React / Tipos / Classes | `PascalCase` | `CallControls`, `RoomMember` |
| Funções, variáveis            | `camelCase`      | `sealRoomKey`                   |
| Constantes de módulo          | `SCREAMING_SNAKE`| `PBKDF2_ITERATIONS`             |
| Schemas Zod                   | `<nome>Schema`   | `sendMessageInputSchema`        |
| Testes                        | `<arquivo>.spec.ts(x)` | `room-key.spec.ts`        |
| Tabelas/colunas SQL           | `snake_case` (Drizzle `casing: 'snake_case'`) | `room_members.encrypted_room_key` |

## Formatação

Biome é a fonte de verdade: 2 espaços, aspas simples, ponto e vírgula, largura 100, trailing commas.
Rode `pnpm lint:fix`. Não discuta formatação em review.

## Dependências

- `pnpm add <pkg>` no workspace correto (`pnpm --filter @myrooms/<ws> add <pkg>`), sempre a última estável.
- Mobile: módulos nativos com `pnpm expo install <pkg>` (garante compatibilidade com o SDK).
- Pacotes internos: `"@myrooms/<pkg>": "workspace:*"`.
- Scripts de instalação (postinstall) exigem aprovação explícita: `pnpm approve-builds <pkg>` (registrado em `pnpm-workspace.yaml`).
