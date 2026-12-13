# AGENTS.md — myrooms

Instruções canônicas para **qualquer agente de código** (Claude Code, Codex, Cursor, Gemini CLI,
Copilot, Windsurf, Aider…) e para humanos. Arquivos específicos de ferramenta (`.claude/CLAUDE.md`,
`.claude/`, `.gemini/`) são apenas **adaptadores finos** que apontam para cá e para `.agents/`.

## O que é

Plataforma privada de comunicação em tempo real (voz, vídeo, screen share 1080p60, chat) para
Desktop e Mobile, com **Allowlist** + **E2EE Zero-Knowledge**. Especificação: [`.agents/specs/v0.1-core.md`](.agents/specs/v0.1-core.md).

## Antes de qualquer tarefa, leia

| Quando                               | Leia                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------- |
| Sempre                               | [`.agents/rules/architecture.md`](.agents/rules/architecture.md)             |
| Sempre                               | [`.agents/rules/coding-standards.md`](.agents/rules/coding-standards.md)     |
| Mexer em auth, chaves, mensagens, S3 | [`.agents/rules/security-e2ee.md`](.agents/rules/security-e2ee.md)           |
| Qualquer UI (desktop, admin, mobile) | [`.agents/rules/design-system.md`](.agents/rules/design-system.md)           |
| Antes de escrever código             | [`.agents/rules/testing-workflow.md`](.agents/rules/testing-workflow.md) (TDD, honeycomb, cobertura) e [`_template-feature.md`](.agents/specs/_template-feature.md) |
| Antes de concluir                    | [`.agents/rules/testing-workflow.md`](.agents/rules/testing-workflow.md)     |
| Rotas e contratos da API             | [`.agents/specs/api.md`](.agents/specs/api.md)                               |
| O que fazer a seguir                 | [`.agents/specs/v0.1-roadmap.md`](.agents/specs/v0.1-roadmap.md)             |
| Lançar uma versão                    | [`.agents/specs/releases.md`](.agents/specs/releases.md)                     |
| Decisões já tomadas                  | [`.agents/ADR/`](.agents/ADR/)                                               |

## Skills (procedimentos passo a passo)

Formato [Agent Skills](https://agentskills.io) (`SKILL.md` com frontmatter `name`/`description`).

- [`create-feature`](.agents/skills/create-feature/SKILL.md) — criar uma feature (server/desktop/mobile/admin).
- [`add-db-migration`](.agents/skills/add-db-migration/SKILL.md) — alterar schema Drizzle e gerar migration.
- [`e2ee-protocol`](.agents/skills/e2ee-protocol/SKILL.md) — protocolo criptográfico (PBKDF2, ECDH P-256, AES-256-GCM).
- [`create-component`](.agents/skills/create-component/SKILL.md) — criar/estender componente do design system (`packages/ui`) com story no Storybook.

## Comandos

```bash
pnpm install                 # instala tudo + git hooks (lefthook via `prepare`)
cp .env.example .env         # configure segredos locais
pnpm infra:up                # Postgres 19, Valkey 9.2, LiveKit, SeaweedFS
pnpm --filter @myrooms/server db:migrate
pnpm dev                     # todos os apps em watch
pnpm lint | pnpm lint:fix    # Biome
pnpm typecheck               # tsc em todos os workspaces
pnpm test                    # Vitest: unitário + integração (precisa de Docker)
pnpm --filter @myrooms/server test:unit   # só unitários do server (sem Docker, ciclo rápido)
pnpm --filter @myrooms/server test:int    # só integração do server (testcontainers)
pnpm quality                 # tudo: lint + typecheck + test + arch + knip
pnpm arch                    # fronteiras da arquitetura (dependency-cruiser)
pnpm knip                    # arquivos/exports/dependências mortos
pnpm test:coverage           # cobertura com piso por pacote (falha abaixo; ver testing-workflow.md)
pnpm agents:verify           # critério de aceite (o mesmo do pre-push)
pnpm --filter @myrooms/server storage:sweep [--dry-run] [--hours <n>]   # apaga anexos órfãos do bucket (mín. 2 h; padrão ATTACHMENT_ORPHAN_HOURS=24)
pnpm --filter @myrooms/ui storybook   # Storybook do design system em :6006 (MCP em :6006/mcp)
pnpm --filter @myrooms/ui-native storybook   # Storybook do mobile em :6007 (aparece como "Mobile" no :6006)
pnpm app <up|mac|android|ios|down|doctor> [--no-build]   # atalho para subir/rodar tudo (scripts/app.mjs)
pnpm stack <up|infra|down|reset|build|logs|ps|migrate>   # stack em containers (infra + server + admin; scripts/stack.mjs)
pnpm build:server | build:admin | build:desktop | build:images   # builds
pnpm test:unit | test:int    # só unitários (rápido) | só integração do server
pnpm db:migrate | db:studio  # banco de desenvolvimento
pnpm clean                   # apaga dist/out/coverage gerados
pnpm app dev                 # recarga rápida: server (tsx watch) + admin + desktop (electron-vite HMR) num terminal
pnpm app dev:ios | dev:android   # mobile com Fast Refresh (dev client + Metro); `--no-build` reabre sem recompilar o nativo
```

Filtrar por workspace: `pnpm --filter @myrooms/<server|desktop|mobile|admin|crypto-core|...> <script>`.

## Regras inegociáveis (resumo)

1. **pnpm** apenas. Novas libs com `pnpm add <pkg>` (sempre a última estável) — nunca fixe versões à mão. No mobile, use `pnpm expo install <pkg>` para módulos nativos.
2. **Sem `any`**, sem `console.log` no server (use `pino`), **Zod** em toda entrada externa.
3. **Features isoladas**: só importe de outra feature via seu `index.ts`. `packages/*` nunca importam `apps/*`.
4. **Zero-Knowledge**: o servidor nunca vê texto claro de mensagens, anexos, RoomKeys ou chaves privadas.
5. **Arquivos só via Presigned URLs** S3 (SeaweedFS/R2/AWS) — o servidor não trafega bytes de arquivos.
6. Não edite: `.env`, `pnpm-lock.yaml`, `apps/mobile/{android,ios}` (gerados pelo prebuild), `apps/server/drizzle/` (gerado), `dist/`/`out/`.
7. **UI só com o design system**: tokens de `@myrooms/design-tokens` e componentes de `@myrooms/ui` — sem cores/raios/sombras soltos. Faltou algo? Crie no pacote (skill `create-component`).
8. **Rota nova ou alterada** → atualize `.agents/specs/api.md` no mesmo commit.
9. **TDD estrito, spec primeiro**: spec em `.agents/specs/` (`_template-feature.md`), plano faseado, e em cada fase o teste vem **antes** do código (vermelho, verde, refatora). Server em **honeycomb**: maioria de testes de integração (`*.int.spec.ts`, Postgres e Valkey reais via testcontainers, **Docker rodando**). Todo comportamento novo vem com teste **e** documentação. Cobertura tem piso por pacote e só sobe (ver `testing-workflow.md`, ADR 009).
10. Tarefa só está pronta com `pnpm quality` (ou `pnpm agents:verify`) passando.
11. **Fluxo de git — só merge, histórico imutável:** trabalho de fase em branch `fase-<n>/<assunto>` e
    PR para `main` com **merge commit**; nunca commit direto na `main`. Marque o item do roadmap no
    mesmo PR. **Nunca** reescreva histórico nem hashes: nada de rebase, cherry-pick, `--amend`,
    `reset` de commits ou push forçado (bloqueados pelo `guard.sh`). Para trazer a base para a sua
    branch, `git merge <base>`; para corrigir algo, um commit novo (ou `git revert`). PRs empilhados
    são mergeados de cima para baixo (#3 → #2 → #1 → `main`). A `main` é **protegida**: só entra por
    PR com os jobs `quality` e `tests` do CI verdes (ADR 009).

## Hooks de agente

Os guardrails acima são **executados** por scripts genéricos em [`.agents/hooks/`](.agents/hooks/README.md):
bloqueio de ações perigosas antes de agir, **lint + typecheck a cada edição** (~0,4 s) e o critério
de aceite completo ao final. Cada harness liga esses
scripts via um adaptador — veja o README para conectar a sua ferramenta.
