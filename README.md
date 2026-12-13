# myrooms

Plataforma **privada** de comunicação em tempo real — chat, voz, vídeo e compartilhamento de tela
(1080p60) — para **Desktop** e **Mobile**, com acesso por **allowlist** e **criptografia de ponta a
ponta zero-knowledge**: o servidor nunca vê mensagens, anexos, mídia das chamadas nem chaves.

> **Estado:** a v0.1 está funcionalmente completa (acesso, amigos e presença, salas e chat com anexos,
> chamadas). Falta o release: servidor em produção, assinatura dos binários e a tag `v0.1.0`
> ([plano de releases](.agents/specs/releases.md)).

## O que tem

| Área | O que faz |
| ---- | --------- |
| **Acesso** | Entrada só para e-mails da allowlist (admin web); login Google/GitHub; frase-senha que protege as chaves no cliente |
| **Amigos e presença** | Pedidos por e-mail, online/ausente/offline em tempo real |
| **Salas e chat** | DMs e grupos, mensagens cifradas, anexos de até 100 MiB cifrados e enviados direto ao bucket |
| **Chamadas** | Voz, vídeo e tela com E2EE; tela própria da chamada, quadros 1:1, controles em ícones; no celular, a tela compartilhada em tela cheia com o aparelho deitado |
| **Plataformas** | macOS (Electron), Android e iOS (Expo); iOS sem compartilhar tela na v0.1 |

## Como funciona (resumo)

```text
  Desktop / Mobile ──(HTTPS + WebSocket)──▶ Server (Fastify) ──▶ Postgres · Valkey · S3
        │                                        │
        │  cifra no aparelho                     └─ emite token curto do LiveKit e recebe webhook
        ▼
   LiveKit (SFU) ◀── só repassa pacotes cifrados
```

- **Frase-senha → KEK (PBKDF2) → chaves**: a identidade ECDH P-256 e as chaves das salas ficam cifradas;
  quem tem só o servidor não lê nada.
- **RoomKey por versão** (AES-256-GCM): adicionar ou remover alguém gira a chave.
- **Anexos**: uma chave por arquivo, dentro dos metadados cifrados; o servidor só assina URLs.
- **Chamadas**: a chave de mídia é derivada da RoomKey (HKDF); o LiveKit só vê quadros cifrados.

Detalhes: [`security-e2ee.md`](.agents/rules/security-e2ee.md), [`e2ee-protocol`](.agents/skills/e2ee-protocol/SKILL.md)
e os [ADRs](.agents/ADR/).

## Estrutura

```text
apps/
  server/     API Fastify (features: auth, users, friends, rooms, messages, storage, calls, admin, account)
  desktop/    Electron: main/ (ipc, auth, media, security, files) · renderer/ (React, features por domínio)
  mobile/     Expo (React Native): src/features por domínio · modules/ (Kotlin do serviço de chamada)
  admin/      Painel web da allowlist
packages/
  shared-types/   schemas Zod e contratos (API, WebSocket)         crypto-core/   cifras (PBKDF2, ECDH, AES-GCM, HKDF)
  client-core/    lógica dos clientes (stores, APIs, chamadas)     media-core/    presets e opções de captura
  design-tokens/  cores, texto, ícones da chamada                  ui/ · ui-native/   design system (web e React Native)
  config/         tsconfig base
infra/    docker-compose (infra + app) · livekit.yaml  scripts/   pnpm app · pnpm stack · pnpm icons
docs/     desenvolvimento e builds                     .agents/   regras, specs, ADRs, skills e hooks
```

Cada feature é isolada: só se importa de outra feature pelo `index.ts` dela, e `packages/*` nunca
importam `apps/*` (verificado por `pnpm arch`).

## Começando

Pré-requisitos: Node ≥ 24, pnpm ≥ 12, Docker. Para o mobile: Xcode (iOS) e/ou JDK + Android SDK.

```bash
pnpm install
cp .env.example .env     # preencha OAuth e INITIAL_ADMIN_EMAIL
pnpm app doctor          # confere os pré-requisitos
pnpm app up              # infra + migrations + server (:3000) e admin (:5174)
pnpm app mac             # empacota e abre o desktop
pnpm app android         # compila, liga o emulador, instala e abre
pnpm app ios             # idem, no simulador
pnpm app dev             # recarga rápida: server + admin + desktop num terminal
pnpm app dev:android     # mobile com Fast Refresh (ou dev:ios)
pnpm app down            # para a infra (mantém os dados)
```

Tarefas do dia a dia (todas na raiz):

```bash
pnpm stack up | down | logs | ps   # a stack inteira em containers (infra + server + admin)
pnpm stack reset                   # derruba e apaga os volumes (pede confirmação)
pnpm build:server | build:admin | build:desktop | build:images
pnpm test:unit                     # rápido, sem Docker
pnpm test:int                      # integração do server (Postgres/Valkey/S3 reais; precisa de Docker)
pnpm db:migrate | db:studio        # banco de desenvolvimento
pnpm clean                         # apaga dist/out/coverage gerados
```

`--no-build` reabre o último build sem recompilar (ao adicionar módulo nativo, **não** use).
Um dispositivo nativo por vez: `android` desliga os simuladores iOS e `ios` desliga o emulador.

| Serviço | URL |
| ------- | --- |
| API | http://localhost:3000 (`/health`) |
| Admin | http://localhost:5174 |
| LiveKit | ws://localhost:7880 |
| S3 (SeaweedFS) | http://localhost:8333 |

Subir peça por peça, gerar APK/IPA/`.dmg` e soluções para problemas comuns:
[`docs/desenvolvimento.md`](docs/desenvolvimento.md).

## Qualidade

```bash
pnpm quality         # lint + typecheck + testes + arch + knip (o mesmo do CI)
pnpm test            # Vitest: unitário e integração (precisa de Docker)
pnpm test:coverage   # cobertura com piso por pacote (só sobe)
pnpm --filter @myrooms/ui storybook          # design system web (:6006)
pnpm --filter @myrooms/ui-native storybook   # design system mobile (:6007)
```

Desenvolvimento **test-first**: spec em `.agents/specs/`, teste vermelho, código, refatoração. O server
usa testes de integração com Postgres e Valkey reais (testcontainers). Os portões rodam no `pre-push`
e no CI (`quality` e `tests`, obrigatórios na `main`). Regras completas:
[`testing-workflow.md`](.agents/rules/testing-workflow.md).

## Contribuindo

- Uma fase = uma branch `fase-<n>/<assunto>` e um PR para `main`, mesclado por **merge commit** com o CI verde.
- **Histórico imutável**: sem rebase, cherry-pick, `--amend` ou push forçado; para atualizar a branch,
  `git merge <base>`.
- Commits em [Conventional Commits](https://www.conventionalcommits.org/) (verificado por hook).
- Rota nova ou alterada atualiza [`api.md`](.agents/specs/api.md) no mesmo commit.

## Documentação

| Para… | Veja |
| ----- | ---- |
| Saber o que falta e a ordem | [`v0.1-roadmap.md`](.agents/specs/v0.1-roadmap.md) |
| Lançar uma versão | [`releases.md`](.agents/specs/releases.md) |
| Rotas e contratos | [`api.md`](.agents/specs/api.md) |
| Arquitetura e padrões | [`architecture.md`](.agents/rules/architecture.md), [`coding-standards.md`](.agents/rules/coding-standards.md) |
| Design system | [`design-system.md`](.agents/rules/design-system.md) |
| Decisões já tomadas | [`.agents/ADR/`](.agents/ADR/) |
| Trabalhar com agentes de código | [`AGENTS.md`](AGENTS.md) |

## Licença

[MIT](LICENSE) — uso livre, inclusive comercial, com manutenção do aviso de copyright.

Os serviços de infraestrutura do `docker-compose` são projetos separados, com licenças próprias, e não
são distribuídos aqui: PostgreSQL (PostgreSQL License), Valkey (BSD-3-Clause), LiveKit Server
(Apache-2.0) e SeaweedFS (Apache-2.0). O SeaweedFS é o S3 de desenvolvimento e pode ser trocado por R2,
AWS S3 ou outro compatível (ADR 003 e 004).
