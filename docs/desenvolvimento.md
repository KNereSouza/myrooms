# Desenvolvimento e builds

Detalhes para rodar cada peça separadamente e gerar os binários. Para o caminho curto, use
`pnpm app` (ver o [README](../README.md)). Variáveis de ambiente: [`.env.example`](../.env.example)
(cada uma tem um comentário).

## Subir o ambiente à mão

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

## Containers (stack empacotada)

Tudo que roda em servidor tem imagem: `apps/server/Dockerfile` (Fastify, multi-stage, usuário não-root,
só dependências de produção) e `apps/admin/Dockerfile` (SPA servida por nginx sem privilégios). O
contexto de build é sempre a **raiz** do monorepo. As migrations rodam como passo único
(`node dist/scripts/migrate.mjs`, serviço `migrate`) antes do server subir.

```bash
pnpm stack up        # infra + migrate + server (:3000) + admin (:5174), esperando ficar saudável
pnpm stack logs server
pnpm stack down      # mantém os volumes; `pnpm stack reset` apaga tudo
pnpm build:images    # só constrói myrooms-server e myrooms-admin
```

- `infra/docker-compose.yml` é a infraestrutura; `infra/docker-compose.app.yml` soma o app por cima
  (use os dois, o `pnpm stack` já faz isso).
- O `VITE_API_URL` do admin é **embutido no build**: gere uma imagem por ambiente
  (`docker build -f apps/admin/Dockerfile --build-arg VITE_API_URL=https://api.exemplo.com .`).
- O endpoint S3 vai dentro das URLs presigned, então precisa ser alcançável pelo server e pelos clientes.
  No compose o padrão é `http://host.docker.internal:8333`; mude com `S3_PUBLIC_ENDPOINT`.
- Desktop e mobile não são containerizáveis (Electron e apps nativos): continuam `pnpm app mac|android|ios`.
- O dia a dia de código segue em `pnpm app dev` (recarga rápida); a stack em containers serve para
  staging, para testar o empacotamento e para o deploy. O CI constrói as duas imagens a cada PR.

## Problemas comuns

| Sintoma | Causa provável | O que fazer |
| ------- | -------------- | ----------- |
| `Found another Vite dev process` no admin | Um `vite` antigo ainda roda na porta | Encerre o processo antigo (`lsof -i :5174`) e suba de novo |
| App Android não envia nem baixa anexos | `localhost:8333` do aparelho não chega ao Mac | `pnpm app android` faz o `adb reverse`; à mão: `adb reverse tcp:8333 tcp:8333` |
| Chamada abre mas ninguém vê ninguém (`sem chave`) | Os dois lados derivaram a chave de mídia de formas diferentes | Atualize os dois apps para a mesma versão (ADR 013) |
| Desktop não conecta ao LiveKit | `LIVEKIT_PUBLIC_URL` aponta para um endereço que o app não alcança | Use o IP da rede local (celular físico) ou `localhost` (simulador) |
| `pnpm install` recusa um pacote recém-publicado | `minimumReleaseAge` | Espere a janela ou revise o `minimumReleaseAgeExclude` em `pnpm-workspace.yaml` |
| `apps/mobile/tsconfig.json` aparece modificado | O Expo reescreve o arquivo ao abrir o Metro | `git checkout apps/mobile/tsconfig.json` antes de commitar |
