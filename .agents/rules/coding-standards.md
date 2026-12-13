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
| Testes (em `test/`, espelhando `src/`) | `<arquivo>.spec.ts(x)` | `room-key.spec.ts`        |
| Tabelas/colunas SQL           | `snake_case` (Drizzle `casing: 'snake_case'`) | `room_members.encrypted_room_key` |

## Estilo de código

### Formatação (automática)

Biome é a fonte de verdade: 2 espaços, aspas simples (duplas em JSX), ponto e vírgula, largura
**100**, trailing commas, imports organizados. O hook do agente e o `pnpm lint:fix` aplicam.
Não discuta formatação em review. Comentários **também** respeitam 100 colunas (o formatador não
os quebra): JSDoc longo vira bloco de várias linhas.

### Regras de estilo verificadas (Biome)

| Regra                                | Padrão                                                        |
| ------------------------------------ | ------------------------------------------------------------- |
| `useBlockStatements`                 | `if`/`for`/`while` **sempre com chaves**, mesmo de uma linha   |
| `noNestedTernary`                    | Sem ternário dentro de ternário: extraia um helper com `if`s  |
| `noDefaultExport`                    | Só exports nomeados (exceto configs e stories, que exigem default) |
| `useComponentExportOnlyModules`      | Arquivo de componente só exporta componentes; constantes e helpers vão para um módulo ao lado (`providers.ts`, `field-styles.ts`) |
| `useNamingConvention`                | `camelCase` (valores e funções), `PascalCase` (tipos e componentes), `CONSTANT_CASE` (constantes de módulo). Propriedades de objeto podem seguir a API externa (`S3_BUCKET_NAME`, `Bucket`, `baseURL`) |
| `useConsistentArrayType`             | `T[]`, não `Array<T>`                                         |
| `useConsistentTypeDefinitions`       | `interface` para objetos; `type` para uniões e aliases        |
| `useNodejsImportProtocol`            | `node:fs`, `node:path`                                        |
| `useExportType` / `useImportType`    | `export type` / `import type` para o que é só tipo            |
| `useTemplate`, `noUselessElse`, `noNegationElse`, `useCollapsedElseIf`, `useSelfClosingElements`, `useFragmentSyntax` | Formas mais simples equivalentes |

Fora da lista (intencionalmente): `noImplicitBoolean`, porque `<Button disabled />` é o idioma do React.

### Convenções (sem regra automática; verificadas em review)

**Ordem dentro de um arquivo:** imports → tipos/interfaces exportados → constantes de módulo →
helpers privados → export principal. Helpers ficam **acima** de quem os usa.

**Imports:** pastas sempre por `…/index` explícito (`'../../shared/api/index'`); dentro da mesma
pasta, o arquivo direto (`'./keys-store'`). Entre features, só o `index.ts` (verificado pelo
`pnpm arch`). Pacotes internos por nome (`@myrooms/crypto-core`), nunca por caminho relativo.

**Funções e componentes:**

```tsx
// ✅ componente: function nomeada + Props `<Nome>Props`, estendendo o elemento raiz
export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  active?: boolean | undefined;
}

/** Caixa com hairline. Ativo = borda `fg`. */
export function Card({ active = false, className, ...rest }: CardProps) {
  return <div className={cx('border p-4', active ? 'border-fg' : 'border-border', className)} {...rest} />;
}

// ✅ decisão com mais de 2 ramos: helper com ifs, não ternário aninhado
function borderColor(palette: Palette, hasError: boolean, focused: boolean): string {
  if (hasError) {
    return palette.danger;
  }
  return focused ? palette.fg : palette.border;
}
```

- Componentes e hooks: `export function` (nunca `const X = () =>`). Hooks começam com `use`.
- Plugins Fastify: `export const xRoutes: FastifyPluginCallback<Opts> = (app, opts, done) => …`
  (ou `FastifyPluginAsync` quando houver `await`).
- Fábricas de serviço: `createXService(deps)` retornando objeto; tipo via `ReturnType`.
- Erros de domínio: `class XError extends Error { override readonly name = 'XError' }`.
- `className` sempre por último no `cx()`, e só para layout.

**Comentários:**

- **JSDoc obrigatório** em funções, classes, componentes, hooks e constantes não óbvias exportadas:
  uma frase dizendo **o que é e por quê** (não repita o tipo). Dispensados: schemas Zod
  (`xSchema`), tabelas e enums do Drizzle, listas literais auto-explicativas.
- Comentário de linha explica decisão não óbvia (segurança, protocolo, workaround), nunca o óbvio.
- Português, frases curtas. Supressões: `// biome-ignore <regra>: <motivo>` numa linha só.

**Assíncrono:** toda Promise é `await`ada ou marcada `void p.catch((err: unknown) => log…)`. Nada
de `.then()` encadeado quando `await` resolve.

**Ambiente:** `process.env` só no módulo de env de cada app (`apps/server/src/shared/env.ts`,
`apps/desktop/main/env.ts`, `apps/*/src/shared/api/config.ts`), validado com Zod.

**Testes:** `describe('<unidade>')` e `it('<comportamento em português>')`, como
`it('recusa sobrescrever chaves existentes (409)')`. Um comportamento por `it`.

**Texto de UI:** minúsculas e a gramática da marca (`[verbo]`, `## seção`, `> status`); ver
`design-system.md`.

## Dependências

- `pnpm add <pkg>` no workspace correto (`pnpm --filter @myrooms/<ws> add <pkg>`), sempre a última estável.
- Mobile: módulos nativos com `pnpm expo install <pkg>` (garante compatibilidade com o SDK).
- Pacotes internos: `"@myrooms/<pkg>": "workspace:*"`.
- Scripts de instalação (postinstall) exigem aprovação explícita: `pnpm approve-builds <pkg>` (registrado em `pnpm-workspace.yaml`).
