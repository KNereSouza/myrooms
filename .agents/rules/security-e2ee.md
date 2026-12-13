# Regra: Segurança, E2EE e Zero-Knowledge

> Status: **obrigatória, não negociável** · ADRs: [002](../ADR/002-e2ee-key-management.md), [003](../ADR/003-s3-generic-storage.md), [012](../ADR/012-anexos-cifrados.md) · Protocolo: [skill e2ee-protocol](../skills/e2ee-protocol/SKILL.md)

## 1. Zero-Knowledge no servidor

O servidor é um **relay de blobs cifrados**. Ele pode ver metadados de roteamento (quem, qual sala,
quando, tamanho), mas **nunca**:

- texto claro de mensagens (`messages.ciphertext` só cifrado);
- nome, tipo, conteúdo ou **chave do arquivo** (FileKey) de anexos (`attachment_meta_encrypted` cifrado com a RoomKey; chave S3 opaca `rooms/<roomId>/<uuid>`, sem nome nem extensão);
- `RoomKey` em claro — só envelopes selados por membro **e por versão** (`room_key_envelopes`, uma linha por sala, membro e `key_version`);
- chave privada do usuário em claro — só `encrypted_private_key` (cifrada com KEK derivada do PIN);
- a frase-senha ou a KEK — **nunca saem do dispositivo**, nem em logs, nem em telemetria.

O que **fica visível** ao servidor e ao bucket de um anexo: o **tamanho do blob cifrado** (arquivo + 28 bytes),
o **horário** do envio, a **sala** e quem enviou. Não há preenchimento (padding) para esconder o tamanho
(fora de escopo da v0.1).

Consequências práticas:
- Proibido adicionar endpoint que receba/retorne plaintext de conteúdo.
- Proibido busca full-text, preview de link ou moderação de conteúdo no servidor.
- Proibido persistir RoomKey/chave privada em claro em **qualquer** lugar: banco, Valkey, logs, S3, `localStorage`, AsyncStorage. Em memória apenas (stores Zustand não persistidas). No mobile, se precisar cache, use `expo-secure-store`.
- O chat guarda as RoomKeys e o texto decifrado **só** no store de chat (`createChatStore`, memória); `lock()` apaga tudo ao sair da conta. O histórico decifrado nunca é gravado no aparelho (spec S4).
- A mensagem é cifrada com **AAD** `myrooms:msg:v1:<roomId>:<keyVersion>:<senderId>`: o servidor não consegue mover uma mensagem de sala, remetente ou versão sem quebrar a verificação. Falha ao decifrar mostra `[mensagem ilegível]`, nunca texto alternativo.
- O servidor não consegue conferir o **conteúdo** dos envelopes (só formato e tamanho) e não há verificação de identidade das chaves públicas ainda (spec S3, antes da v0.1 final).
- Toda cifragem/decifragem usa **somente** `@myrooms/crypto-core`. Proibido implementar criptografia ad-hoc em app.

### 1.1 Troca de frase-senha

`PUT /api/users/me/vault` troca só o cofre (`encrypted_private_key`, `key_salt`, `key_params`). A
chave pública **nunca** muda por essa rota (o corpo é estrito e a recusa se vier). O servidor confere
o cofre novo com `validateKeyUpload` contra a chave pública já gravada e só grava se o cofre atual
ainda for o informado em `currentEncryptedPrivateKey` (comparação atômica no `UPDATE`): outro
aparelho que trocou antes causa `409 VAULT_CHANGED`. Limite de 5 tentativas por minuto por usuário.
A frase (atual e nova) e as chaves continuam só no cliente.

## 2. Mídia (LiveKit)

- E2EE de mídia via *Insertable Streams*, com a chave da chamada **derivada da RoomKey** (`deriveCallKey`: HKDF-SHA256, `info = myrooms:call:v1:<roomId>:<keyVersion>`) e usada como chave compartilhada. O SFU e o servidor nunca têm a chave. Desktop e celular precisam derivar os quadros do mesmo jeito (PBKDF2 sobre os mesmos bytes): ver ADR [013](../ADR/013-e2ee-de-midia-das-chamadas.md). Sem E2EE ativo a chamada não começa; quem não decifra aparece como `sem chave`, sem mídia.
- Tokens LiveKit (JWT) emitidos **apenas** pelo server após verificar sessão e pertencimento à sala; TTL curto (≤ 10 min); `roomJoin` só para a sala solicitada.
- Webhooks LiveKit: verificar assinatura com `WebhookReceiver` antes de processar.

## 3. Controle de acesso (Allowlist)

- Cadastro só para e-mails em `allowed_emails`. Aplicado no Better Auth via `databaseHooks.user.create.before` (`features/auth/auth.ts`), que lança `APIError('FORBIDDEN')` para e-mails fora da lista. **Não remova nem contorne este hook.**
- O papel (`admin`/`user`) do novo usuário vem da allowlist, nunca do cliente.
- `INITIAL_ADMIN_EMAIL` é semeado (idempotente) no boot.
- Somente SSO (Google/GitHub). `emailAndPassword` permanece desabilitado.
- Rotas `/api/admin/*` exigem `requireSession` + `requireAdmin`. Usuários `banned` são bloqueados em todas as rotas autenticadas e no WebSocket.
- Toda rota autenticada valida **pertencimento** (ex.: usuário é membro da sala) — não confie em IDs vindos do cliente.

## 3.1 Superfície HTTP e WebSocket

- **WebSocket:** o handshake leva o cookie de sessão, então valide o `Origin` contra
  `CORS_ORIGINS` (proteção contra Cross-Site WebSocket Hijacking — OWASP) e recuse banidos.
  Implementado em `shared/ws/gateway.ts`; não remova.
- **Limites:** limite global por IP (`@fastify/rate-limit`, estado no Valkey) + limitador do Better
  Auth nas rotas de auth (`/sign-in/social` mais restrito).
- **Cabeçalhos:** `@fastify/helmet` sempre registrado.
- **Proxy:** `TRUST_PROXY=true` só atrás de proxy reverso confiável; senão o IP é forjável.
- **Erros:** nunca devolva stack, SQL ou mensagens internas (o `errorHandlers` garante o 500 genérico).

## 4. Arquivos (S3 Presigned URLs)

- Bytes de arquivos **nunca** passam pelo servidor. Fluxo: cliente cifra com uma **FileKey** aleatória por anexo
  → pede `POST /api/storage/presign` (`put`) → `PUT` direto no bucket → envia a mensagem com `attachmentKey` e
  `attachmentMetaEncrypted` (nome, tipo, tamanho e FileKey, cifrados com a RoomKey). Detalhes: [ADR 012](../ADR/012-anexos-cifrados.md).
- Blob = `iv(12) ‖ AES-256-GCM(FileKey, bytes)`; os dois blocos de AAD (`myrooms:file:v1:...` e
  `myrooms:att-meta:v1:...`) amarram o blob à sala e o metadado à mensagem. Falha de decifragem = erro, nunca
  fallback.
- **Limite de 100 MiB** (`MAX_ATTACHMENT_BYTES`): é uma **constante compartilhada** em `@myrooms/shared-types`
  (cliente e servidor leem a mesma), **não** uma variável de ambiente. O `put` pede o tamanho do blob (arquivo +
  `ATTACHMENT_BLOB_OVERHEAD_BYTES` = 28) e o servidor confere que o objeto subido tem exatamente esse tamanho.
- Presigned URLs com expiração curta (`S3_PRESIGN_EXPIRES_SECONDS`, padrão 300s), `Content-Type: application/octet-stream`.
- `presignGet` só após verificar que o solicitante pode ler a **mensagem** (membro e versão da chave ≥ a da entrada).
- Bucket **privado** (sem acesso anônimo). **CORS do bucket:** as transferências do desktop saem do processo
  principal do Electron e as do celular usam o `fetch` nativo, então **nenhum cliente depende de CORS** para
  anexos; só configure CORS (`PUT`/`GET` das origens dos clientes) se um cliente web passar a transferir
  direto, e então por provedor (SeaweedFS, R2, AWS).
- O processo principal do desktop só envia/baixa em URLs que ele mesmo recebeu do `presign` (`guardStorage`):
  um renderer comprometido não vira proxy para endereços internos.
- **Arquivo claro no aparelho:** no celular, a cópia do seletor e o arquivo baixado vão ao cache e são apagados
  assim que lidos ou compartilhados; no desktop o arquivo só é gravado onde a pessoa escolher no diálogo do sistema.
  O nome vem dos metadados e é saneado (`safeFileName`) antes de tocar o disco.
- **Órfãos:** upload sem mensagem fica no bucket. `pnpm --filter @myrooms/server storage:sweep [--dry-run] [--hours <n>]`
  apaga os de `rooms/` sem mensagem que os use e mais velhos que `ATTACHMENT_ORPHAN_HOURS` (padrão 24, mínimo 2).
  Rode periodicamente (cron) ou use uma regra de lifecycle do provedor. Excluir um grupo apaga seus objetos.

## 5. Segredos e configuração

- Segredos só em `.env` (não versionado) ou no secret manager do deploy. `.env.example` documenta, sem valores reais.
- Agentes **não leem nem editam `.env`** (bloqueado pelos hooks). Peça ao humano.
- `BETTER_AUTH_SECRET` e `LIVEKIT_API_SECRET` com ≥ 32 caracteres (validado por Zod).
- Cookies de sessão: `httpOnly`, `secure` em produção, `sameSite=lax`.
- CORS: lista explícita (`CORS_ORIGINS`), nunca `*` com credenciais.

## 6. Electron (checklist oficial de segurança)

Implementado em `apps/desktop/main/security/security.ts` (política pura e testada em `security-policy.ts`):

- `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, CSP no `index.html`.
- **Navegação restrita** (`will-navigate`): só o app, a API e os provedores OAuth. `<webview>` bloqueado.
- **Janelas novas negadas**; `shell.openExternal` só para `http(s)` (nunca `file:`, `smb:`, esquemas custom).
- **Permissões:** `setPermissionRequestHandler`/`CheckHandler` liberam só `media`, `display-capture`,
  `fullscreen` e `clipboard-sanitized-write`, e só para o próprio app (o padrão do Electron aprova tudo).
- **IPC:** todo handler chama `assertTrustedSender(event)` e valida os argumentos com Zod; nunca
  exponha `ipcRenderer` cru ao renderer.
- **Fuses** (`electron-builder.yml`): `runAsNode` e `NODE_OPTIONS` desligados, cookies cifrados,
  integridade do asar e carregamento só do asar.
- Mantenha o Electron atualizado: ele embute Chromium e Node.
