# Regra: Arquitetura (Feature-Based Monorepo)

> Status: **obrigatória** · ADR relacionado: [001](../ADR/001-monorepo-feature-based.md), [003](../ADR/003-s3-generic-storage.md)

## 1. Mapa do monorepo

| Caminho                 | Papel                                                                 | Pode importar                         |
| ----------------------- | --------------------------------------------------------------------- | ------------------------------------- |
| `apps/server`           | API REST (Fastify), Better Auth, WebSocket, tokens LiveKit, presigner | `packages/*`                          |
| `apps/desktop`          | Electron (`main/`) + React (`renderer/src/`)                          | `packages/*`                          |
| `apps/mobile`           | React Native / Expo Prebuild (`src/`)                                 | `packages/*`                          |
| `apps/admin`            | Painel web de allowlist/usuários                                      | `packages/*`                          |
| `packages/shared-types` | Schemas Zod, DTOs, eventos WS, enums                                  | `zod`                                 |
| `packages/crypto-core`  | Primitivas E2EE isomórficas (Web Crypto)                              | nada (só a plataforma)                |
| `packages/media-core`   | Presets LiveKit e tipos de chamada                                    | nada                                  |
| `packages/client-core`  | Lógica de cliente de desktop e mobile: chamadas à API, tempo real (WS), stores | `shared-types`, `zod`, `zustand` |
| `packages/config`       | `tsconfig.*.json` compartilhados                                      | —                                     |
| `packages/design-tokens`| Tokens visuais (TS + tema Tailwind v4) — [ADR 005](../ADR/005-design-system.md) | nada (só a plataforma)  |
| `packages/ui`           | Componentes React DOM do design system + Storybook (MCP)              | `packages/design-tokens`, `react`     |
| `packages/ui-native`    | Componentes React Native do design system (mesma API/voz do `ui`)     | `packages/design-tokens`, `react`, `react-native` |

**Proibido** (verificado por `pnpm arch` / dependency-cruiser, no pre-push e no CI):
- `packages/*` importar qualquer coisa de `apps/*`.
- Um app importar código de outro app (ex.: desktop importar de `apps/server`). Compartilhe via `packages/`.
- `packages/crypto-core` e `packages/media-core` dependerem de libs de runtime específicas (Node, DOM, RN). Devem funcionar em browser, Electron, Node e React Native (com polyfill).

## 2. Isolamento de features

Cada app organiza o código em `features/<nome>/` + `shared/`.

```text
features/<nome>/
├── index.ts          ← ÚNICA superfície pública da feature
├── *.ts / *.tsx      ← internos (rotas, serviços, componentes, hooks, stores)
```

**Testes ficam fora do código de produção**, em `test/` na raiz do pacote, espelhando `src/`
(`src/features/rooms/rooms-service.ts` → `test/features/rooms/rooms-service.spec.ts`). No desktop, `test/main/`,
`test/renderer/` e `test/config/`. Harness e fakes do server: `apps/server/test/support/`. Stories
(`*.stories.tsx`) são documentação visual e continuam ao lado do componente.

Regras:
1. Uma feature **nunca** importa arquivos internos de outra: `import { x } from '../friends/friends-service'` ❌ → `import { x } from '../friends/index'` ✅ (ou evite a dependência).
2. Comunicação entre features: (a) contrato público em `index.ts`, (b) código em `shared/`, ou (c) eventos (WS / pub-sub Valkey). Prefira (c) para efeitos colaterais.
3. `shared/` **não** importa de `features/` — exceto tipos via `index.ts` quando inevitável (ex.: `shared/middleware` usa o tipo `Auth`).
4. Dependências cíclicas entre features são bug.
5. Uma feature pode ser removida apagando sua pasta + seu registro em `app.ts`/roteador.

## 3. Server (`apps/server`)

- `src/index.ts` só faz bootstrap (env → logger → db/kv → `buildApp` → listen). Toda montagem fica em `src/app.ts`.
- Cada feature expõe um **plugin Fastify** (`<feature>Routes`) registrado em `app.ts` com `prefix`.
- Dependências são injetadas (factories `createX(deps)`), não importadas como singletons globais — facilita testes.
- `shared/db` = cliente + schema Drizzle consolidado; `shared/kv` = Valkey; `shared/ws` = gateway e registro de conexões; `shared/middleware` = guards (`requireSession`, `requireAdmin`).

## 4. Clientes (desktop, mobile, admin)

- `shared/api` = clientes HTTP/Better Auth; `shared/ws` = conexão WS tipada com `@myrooms/shared-types`; `shared/store` = stores Zustand globais; `shared/ui` = composições visuais do app sem regra de negócio, montadas com `@myrooms/ui` (componentes reutilizáveis entre apps vão para `packages/ui`).
- Estado de feature fica na feature (store Zustand local). Só promova para `shared/store` o que é realmente global (sessão, chaves em memória).
- **Desktop:** APIs Node/Electron só no `main/`. O renderer acessa capacidades nativas **apenas** via `window.myrooms` (preload + `contextBridge`). `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` sempre.
- **Mobile:** `android/` e `ios/` são gerados por `expo prebuild` (CNG) e não versionados. Customizações nativas = `app.json` ou config plugin em `apps/mobile/plugins/`.

## 5. Storage agnóstico (S3)

- Todo acesso a object storage passa por `features/storage` (`createStorageService`), usando apenas `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`.
- Proibido SDK proprietário (R2 bindings, MinIO SDK, etc.) ou lógica condicional por provedor fora da config (`S3_ENDPOINT`, `S3_FORCE_PATH_STYLE`).
- Troca de provedor = troca de variáveis de ambiente, zero mudança de código.

## 6. Organização interna e tamanho

Regras para o código **crescer sem virar bagunça** (aplicadas em revisão; as de dependência, por `pnpm arch`).

- **Pastas por domínio, não por tipo.** Dentro de um pacote ou de `main/`, agrupe por assunto
  (`client-core/{api,account,chat,calls,friends,realtime}`, `ui-native/{call,chat,auth,…}` espelhando o
  `ui`, `desktop/main/{ipc,auth,media,security,files}`). Evite pasta com mais de ~15 arquivos soltos.
- **Um componente (ou conceito) por arquivo**, com o nome do arquivo igual ao do que ele exporta
  (`login-panel.tsx` → `LoginPanel`). A story fica ao lado; o spec, em `test/` espelhando o caminho.
- **Tamanho:** passou de ~300 linhas de código (fora spec), divida. O chat é o exemplo: a fábrica
  `createChatStore` só compõe as partes (`chat-crypto`, `chat-sending`, `chat-receiving`,
  `chat-downloads`) que compartilham um `ChatContext` (mapas em memória e acesso ao estado).
- **Stores de `client-core` em partes.** Estado e ações públicas ficam em `*-store.ts`; o que for
  puro vai para `*-helpers.ts` (testado sozinho); textos e limites para `*-text.ts`; tipos
  públicos para `*-types.ts`. Cada parte recebe o contexto e devolve só o que outras partes usam.
- **Sem módulo de fachada.** Não crie `export {}` "para depois": a pasta nasce quando há código
  (a skill `create-feature` diz o que uma feature leva).
- **Nomes descritivos:** verbo para função (`openRoom`, `resendAfterStale`), substantivo para
  tipo, nada de abreviações que só o autor entende. Constantes de texto em português viram uma
  constante nomeada (`NOT_OPEN`), nunca um literal repetido.
- **Comentário diz o porquê**, não o quê. Um `/** */` curto em cada função exportada; sem
  comentário que repete o código.
- **Duplicação entre plataformas:** lógica sem `react` vai para `client-core`; só o que depende de
  DOM ou de React Native fica no `ui`/`ui-native` ou no app.
