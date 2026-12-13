# myrooms

Plataforma privada de comunicação em tempo real — voz, vídeo, screen share 1080p60 com áudio do
sistema e chat — para Desktop e Mobile, com **Allowlist** e **criptografia ponta a ponta (Zero-Knowledge)**.

## Stack

| Camada    | Tecnologia                                                                     |
| --------- | ------------------------------------------------------------------------------ |
| Monorepo  | pnpm workspaces · Turborepo · TypeScript strict · Biome · Vitest · Lefthook    |
| Server    | Fastify · Better Auth (Google/GitHub + admin) · Drizzle/PostgreSQL 19 · Valkey 9.2 · LiveKit SDK · S3 SDK · Zod · pino |
| Desktop   | Electron · React · Vite · Tailwind · livekit-client · Zustand                  |
| Mobile    | Expo (dev-client / Prebuild) · @livekit/react-native · react-native-quick-crypto · Zustand |
| Admin     | React · Vite · Tailwind · Better Auth client                                   |
| Infra     | Docker Compose: Postgres 19, Valkey 9.2, LiveKit Server, SeaweedFS             |

## Estrutura

```text
apps/      server · desktop · mobile · admin
packages/  shared-types · crypto-core · media-core · design-tokens · ui · ui-native · config
infra/     docker-compose.yml · livekit.yaml
scripts/   pnpm app (rodar a stack e os apps) · pnpm icons
.agents/   regras, skills, specs, ADRs, relatórios e hooks para agentes de código (qualquer harness)
.config/   configs de ferramentas que aceitam outro lugar (lefthook, knip, dependency-cruiser)
```

Na raiz ficam só os arquivos que as ferramentas exigem lá (`package.json`, `pnpm-*`, `turbo.json`,
`biome.json`, `.editorconfig`, `.nvmrc`, `.gitignore`, `.env.example`, `.mcp.json`) e as convenções
do GitHub e dos agentes (`README.md`, `LICENSE`, `AGENTS.md`).

## Atalho: `pnpm app`

Um comando para tudo. Ele detecta o JDK, o Android SDK, os emuladores e os simuladores sozinho.

```bash
pnpm install
pnpm app            # menu interativo
pnpm app doctor     # verifica pré-requisitos
pnpm app up         # infra + migrations + server (:3000) e admin (:5174) em dev
pnpm app mac        # empacota e abre o app desktop
pnpm app android    # compila, liga o emulador, instala e abre
pnpm app ios        # compila, liga o simulador, instala e abre (iPhone Pro mais recente)
pnpm app ios --device "iPhone 17"   # escolhe o simulador (ou MYROOMS_IOS_DEVICE)
pnpm app down       # para a infra (mantém os dados)
```

Use `--no-build` em `mac`/`android`/`ios` para reabrir o último build sem recompilar.
Um dispositivo por vez: `android` desliga os simuladores iOS e `ios` desliga o emulador Android e o Gradle.
Os comandos detalhados estão abaixo, caso precise de algo específico.

Ícones e favicon (`[m]_`) de todos os apps são gerados por `pnpm icons`.

## Começando (passo a passo manual)

Pré-requisitos: Node ≥ 24, pnpm ≥ 12, Docker.

```bash
pnpm install                                  # deps + git hooks
cp .env.example .env                          # preencha OAuth e INITIAL_ADMIN_EMAIL
pnpm infra:up                                 # sobe Postgres, Valkey, LiveKit, SeaweedFS
pnpm --filter @myrooms/server db:migrate      # aplica migrations
pnpm dev                                      # server :3000 · desktop · admin :5174
```

| Serviço         | URL                                   |
| --------------- | ------------------------------------- |
| API             | http://localhost:3000 (`/health`)     |
| Admin           | http://localhost:5174                 |
| LiveKit         | ws://localhost:7880                   |
| SeaweedFS S3    | http://localhost:8333 (filer UI: http://localhost:8888) |

Mobile (requer dev build nativo):

```bash
pnpm --filter @myrooms/mobile prebuild
pnpm --filter @myrooms/mobile ios       # ou android
```

Android APK de release (JS embutido, assinado com a chave de debug — serve para testes):

```bash
# Sem JDK no sistema? Use o que vem com o Android Studio:
export JAVA_HOME="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
export ANDROID_HOME="$HOME/Library/Android/sdk"

pnpm --filter @myrooms/mobile build:android
adb install -r apps/mobile/android/app/build/outputs/apk/release/app-release.apk
```

No emulador, o `pnpm app android` roda `adb reverse` das portas 3000 (API e retorno do OAuth) e 8333
(S3: o servidor assina as URLs de anexo com `localhost:8333`, e o app envia e baixa direto do bucket);
no modo `dev` também a 8081 (Metro). Rodando à mão, faça o mesmo antes de abrir o app.

iOS de release para o simulador (requer Xcode e CocoaPods: `brew install cocoapods`):

```bash
pnpm --filter @myrooms/mobile build:ios
xcrun simctl boot "iPhone 18 Pro"   # ou outro simulador de `xcrun simctl list devices`
xcrun simctl install booted apps/mobile/ios/build/Build/Products/Release-iphonesimulator/myrooms.app
xcrun simctl launch booted dev.myrooms.app
open /Applications/Xcode.app/Contents/Applications/DeviceHub.app   # janela do simulador (Xcode 27+)
```

Para rodar num iPhone físico é preciso uma conta Apple Developer (Team) configurada no Xcode.

Desktop macOS (`.dmg` + `.zip` em `apps/desktop/release/`):

```bash
pnpm --filter @myrooms/desktop package:mac            # Apple Silicon (arm64)
pnpm --filter @myrooms/desktop package:mac:x64        # Intel
pnpm --filter @myrooms/desktop package:mac:universal  # binário universal
```

O build usa assinatura ad-hoc (sem certificado Apple). Na primeira execução, clique com o botão
direito em **myrooms.app → Abrir**. Para distribuir, configure um certificado Developer ID
(`CSC_LINK`/`CSC_KEY_PASSWORD`) e a notarização, e remova `identity: "-"` de
`apps/desktop/electron-builder.yml`. A `VITE_API_URL` é embutida no build a partir do `.env`.

## Qualidade

```bash
pnpm quality        # tudo abaixo
pnpm lint           # Biome (regras estritas)
pnpm typecheck      # TypeScript em todos os workspaces
pnpm test           # Vitest
pnpm arch           # fronteiras da arquitetura (dependency-cruiser)
pnpm knip           # código, exports e dependências mortos
pnpm test:coverage  # cobertura (crypto-core ≥ 90%)
```

Os mesmos portões rodam no `pre-push` e no CI (`.github/workflows/ci.yml`). Agentes de código
recebem lint + typecheck a cada edição (`.agents/hooks/check-file.sh`). API: [`.agents/specs/api.md`](.agents/specs/api.md).

Git hooks: `pre-commit` → Biome nos arquivos staged + segredos; `commit-msg` → Conventional Commits; `pre-push` → os portões acima.

## Roadmap e contribuição

O caminho até a v0.1 está em [`.agents/specs/v0.1-roadmap.md`](.agents/specs/v0.1-roadmap.md). Cada fase
é entregue em branch `fase-<n>/<assunto>` com PR para `main` (**merge commit**, CI verde). O histórico é
imutável: sem rebase, cherry-pick, amend ou push forçado — branches são atualizadas com `git merge`.

## Trabalhando com agentes de código

Comece por [`AGENTS.md`](AGENTS.md). Toda a governança fica em [`.agents/`](.agents/README.md) e
é independente de ferramenta; Claude Code, Codex, Cursor, Gemini CLI e outros leem as mesmas regras e
podem ligar os mesmos hooks.

## Licença

[MIT](LICENSE) — uso livre, inclusive comercial, com manutenção do aviso de copyright.

Os serviços de infraestrutura usados no `docker-compose` são projetos separados, com licenças
próprias, e não são distribuídos com este código: PostgreSQL (PostgreSQL License), Valkey
(BSD-3-Clause), LiveKit Server (Apache-2.0) e SeaweedFS (Apache-2.0). O SeaweedFS é o backend S3
de desenvolvimento/self-hosted e pode ser trocado por R2, AWS S3 ou outro serviço compatível (ADR 003, ADR 004).
