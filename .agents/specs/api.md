# API do server (`apps/server`) — referência

> Fonte de verdade dos contratos: schemas Zod em `packages/shared-types`. Este documento descreve
> as rotas que existem **hoje**. Ao criar ou mudar uma rota, atualize esta tabela no mesmo PR
> (skill `create-feature`).

Base local: `http://localhost:3000`. Tudo responde JSON (`content-type: application/json`).

## Rotas

| Método | Caminho                | Auth                | Corpo / resposta                                         | Feature            |
| ------ | ---------------------- | ------------------- | -------------------------------------------------------- | ------------------ |
| GET    | `/health`              | —                   | `200 { "status": "ok" }`                                 | `app.ts`           |
| GET/POST | `/api/auth/*`        | Better Auth         | Fluxos do Better Auth (SSO Google/GitHub, sessão, admin) | `features/auth`    |
| GET    | `/auth/desktop`        | —                   | Página de retorno do SSO do desktop (abre o app por `dev.myrooms.desktop://`); `?error=` mostra a falha | `features/auth` |
| GET    | `/auth/desktop.js`     | —                   | Script da página acima (a CSP não aceita script inline)  | `features/auth`    |
| GET    | `/api/users/me`        | sessão              | `200 Me` (`meSchema`: perfil + cofre)                    | `features/users` |
| POST   | `/api/users/me/keys`   | sessão              | `uploadKeysInputSchema` → `204`; `409` se já houver chaves | `features/users` |
| PUT    | `/api/users/me/vault`  | sessão              | `changeVaultInputSchema` → `204`; troca a frase-senha (só o cofre) | `features/users` |
| GET    | `/api/admin/allowlist` | sessão + admin      | `200 AllowedEmail[]` (mais recentes primeiro)            | `features/admin`   |
| POST   | `/api/admin/allowlist` | sessão + admin      | `createAllowedEmailInputSchema` → `201 AllowedEmail`     | `features/admin`   |
| DELETE | `/api/admin/allowlist/:id` | sessão + admin  | `204`                                                    | `features/admin`   |
| GET    | `/api/friends`         | sessão              | `200 FriendsList`: `{ friends, incoming, outgoing, blocked }` | `features/friends` |
| POST   | `/api/friends/requests` | sessão             | `sendFriendRequestInputSchema` → `201 Friendship` (`pending`) ou `200` (`accepted`, se o outro já tinha pedido) | `features/friends` |
| PATCH  | `/api/friends/:id`     | sessão              | `respondFriendRequestInputSchema` → `200 Friendship` (`accept`, `block`) ou `204` (`reject`) | `features/friends` |
| DELETE | `/api/friends/:id`     | sessão              | `204`: desfaz amizade, cancela pedido enviado ou desbloqueia | `features/friends` |
| GET    | `/api/account/sessions` | sessão             | `200 AccountSession[]`: aparelhos conectados (sem o token) | `features/account` |
| DELETE | `/api/account/sessions/:id` | sessão         | `204`; `409 CANNOT_REVOKE_CURRENT`; `404` se não for sua | `features/account` |
| DELETE | `/api/account/sessions` | sessão             | `200 { revoked }`: encerra todas as outras               | `features/account` |
| GET    | `/api/rooms`           | sessão              | `200 RoomSummary[]`: salas da pessoa (mais recente primeiro), com membros, `unreadCount` e `lastMessageAt`; nunca envelope nem texto | `features/rooms` |
| POST   | `/api/rooms`           | sessão              | `createRoomInputSchema` → `201 RoomDetail` (ou `200` com a DM que já existia); `403 NOT_FRIENDS`, `400 INVALID_MEMBERS`/`INVALID_ENVELOPE`, `409 MEMBER_KEYS_NOT_SET`; 10 por minuto | `features/rooms` |
| GET    | `/api/rooms/:id`       | sessão              | `200 RoomDetail`: membros com `publicKey` e os **envelopes de quem pede** (uma por versão que pode abrir); `404` igual para quem não é membro, sala inexistente e id inválido | `features/rooms` |
| PUT    | `/api/rooms/:id/members` | sessão (admin)     | `changeMembersInputSchema` → `204`: troca a lista completa de membros e a chave (rotação, `keyVersion` = atual + 1, compare-and-swap); encerra a chamada da sala, se houver (`call.ended key_rotated`); `409 KEY_VERSION_CONFLICT` (`details.currentKeyVersion`), `403 NOT_OWNER`/`NOT_FRIENDS`, `400 NOT_A_GROUP`/`INVALID_MEMBERS`/`INVALID_ENVELOPE`, `409 MEMBER_KEYS_NOT_SET`; eventos `room.created`/`room.updated`/`room.removed` | `features/rooms` |
| DELETE | `/api/rooms/:id`       | sessão (admin)       | `204`: exclui o grupo (membros, envelopes e mensagens), encerra a chamada da sala, se houver (`call.ended room_deleted`) e apaga os objetos de `rooms/<roomId>/` do bucket (se o bucket falhar, a sala é excluída mesmo assim, o erro vai para o log e a varredura `storage:sweep` limpa depois); `403 NOT_OWNER`, `400 NOT_A_GROUP`, `404`; evento `room.removed` a todos os membros | `features/rooms` |
| PUT    | `/api/rooms/:id/read`  | sessão (membro)     | `204`: marca a sala como lida agora (zera o `unreadCount` só de quem leu); `404` se não for membro | `features/rooms` |
| GET    | `/api/rooms/:id/messages` | sessão (membro)  | `?before=<messageId>&limit=1..100` (padrão 50) → `200 { messages, nextBefore }`: da mais nova para a mais antiga, só de `keyVersion` ≥ a da primeira chave de quem pede; `nextBefore` é `null` na última página; cada mensagem traz `attachmentKey` e `attachmentMetaEncrypted` (`null` quando não há anexo); `400` (limite ou cursor inválido), `404` (não é membro) | `features/messages` |
| POST   | `/api/storage/presign` | sessão (membro)     | `{ op: 'put', roomId, size }` (tamanho do blob cifrado: arquivo de até 100 MiB + 28 bytes de IV e tag) ou `{ op: 'get', roomId, key }` → `200 { url, key, expiresAt, headers }`: o `put` emite chave opaca `rooms/<roomId>/<uuid>` (o `PUT` precisa mandar `headers` e exatamente `size` bytes) e registra no Valkey quem pediu (TTL 1 h); o `get` só assina o anexo de uma mensagem da sala que a pessoa pode ler (versão ≥ a da entrada); `400 VALIDATION_ERROR`, `401`, `403 NOT_FRIENDS` (DM sem amizade, só no `put`), `404 NOT_FOUND` (igual para não membro, sala inexistente e anexo que não vale), `429 RATE_LIMITED` (30 por minuto) | `features/storage` |
| POST   | `/api/calls/token`     | sessão               | `callTokenInputSchema` `{ roomId, keyVersion }` → `200 callTokenSchema` `{ url, token, expiresAt }`: token de entrada na chamada da sala (JWT do LiveKit, `identity` = userId, sem `canPublishData`, validade `CALL_TOKEN_TTL_SECONDS`); `404 NOT_FOUND` (não é membro, sala inexistente ou id torto, todos iguais), `403 NOT_FRIENDS` (DM), `409 STALE_KEY_VERSION { currentKeyVersion }`, `400 VALIDATION_ERROR`, `429 RATE_LIMITED` (20/min por pessoa), `503 CALLS_UNAVAILABLE` (LiveKit fora do ar) | `calls` |
| POST   | `/api/calls/webhook`   | assinatura do LiveKit | corpo **cru** `application/webhook+json` (até 64 KB, senão `413`); `Authorization` = JWT do LiveKit com o `sha256` do corpo (`401` se ausente, inválido ou adulterado). `participant_joined`/`participant_left`/`room_finished` de uma sala do app atualizam o estado no Valkey e enviam `call.updated`; o resto, sala de fora e id de evento repetido (10 min) dão `200` sem efeito | `calls` |
| GET    | `/api/calls/active`    | sessão               | `200 activeCallsSchema` `{ calls: [{ roomId, participants }] }`: só as salas em que sou membro e que têm gente | `calls` |
| GET    | `/ws`                  | sessão + `Origin`   | WebSocket (ver abaixo)                                   | `shared/ws`        |

Chamadas: contrato completo em [`chamadas.md`](chamadas.md).

### `GET /api/friends`

`200 { friends, incoming, outgoing, blocked }`, mais novos primeiro. Cada item é `{ id, user, createdAt }`
(`id` é o da amizade, usado no `PATCH`/`DELETE`); `friends` traz também `presence`
(`online | away | offline`, lida do Valkey).
`user` tem só `id`, `name`, `image` e `publicKey`: **nunca e-mail nem cofre**. Quem foi bloqueado não
vê a linha em nenhuma lista; `blocked` lista só quem **você** bloqueou.

### `POST /api/friends/requests`

Corpo `{ "addresseeEmail": "bia@example.com" }` (aparado e em minúsculas). Spec: `amigos-presenca.md`.

| Resposta | Quando |
| -------- | ------ |
| `201 Friendship` | pedido criado (`status: pending`, `requesterId` = você) |
| `200 Friendship` | o outro já tinha pedido a você: os pedidos se cruzam e viram `accepted` |
| `400 CANNOT_ADD_SELF` / `VALIDATION_ERROR` | o próprio e-mail / corpo inválido |
| `404 USER_NOT_FOUND` | e-mail sem conta **ou** quem bloqueou você (a rota não revela qual) |
| `409 USER_BLOCKED` / `ALREADY_REQUESTED` / `ALREADY_FRIENDS` | você bloqueou o usuário / pedido pendente / já são amigos |
| `429 RATE_LIMITED` | mais de 10 pedidos por minuto por usuário (contador no Valkey) |

### `PATCH` e `DELETE /api/friends/:id`

`:id` é o id da amizade (UUID; outro formato responde `400`). **Terceiros e o usuário bloqueado recebem
`404 NOT_FOUND`**: a rota não revela que a linha existe nem que houve bloqueio.

| Chamada | Quem | Resultado |
| ------- | ---- | --------- |
| `PATCH {action:'accept'}` | destinatário de um pedido pendente | `200 accepted` |
| `PATCH {action:'reject'}` | destinatário de um pedido pendente | `204`, linha apagada, quem pediu não é avisado |
| `PATCH {action:'block'}` | qualquer parte, pedido pendente ou amizade | `200 blocked`, o bloqueador vira `requesterId`; repetir é idempotente |
| `DELETE` | qualquer parte (no bloqueio, só o bloqueador) | `204`, linha apagada |

Erros: `403 FORBIDDEN` (quem pediu tentando aceitar/recusar o próprio pedido), `409 NOT_PENDING`
(aceitar/recusar o que não está pendente), `404 NOT_FOUND`, `400 VALIDATION_ERROR`. Os eventos WS
dessas mudanças chegam no passo 6 da spec.

### Better Auth (`/api/auth/*`)

Endpoints usados pelos clientes:

| Endpoint                         | Uso                                                           |
| -------------------------------- | ------------------------------------------------------------- |
| `POST /api/auth/sign-in/social`  | Inicia o SSO (`{ provider: 'google' \| 'github', callbackURL }`) |
| `GET /api/auth/callback/:provider` | Retorno do OAuth. Erros voltam como `?error=` no `callbackURL` |
| `GET /api/auth/get-session`      | Sessão atual (`null` se não houver); inclui `user.publicKey`   |
| `POST /api/auth/sign-out`        | Encerra a sessão                                               |

Além desses, o plugin `@better-auth/electron` expõe `GET /api/auth/electron/init-oauth-proxy` e
`POST /api/auth/electron/token` (troca do código de uso único por sessão, com PKCE), usados pelo
processo main do desktop — ver ADR 008. Os apps nunca chamam esses dois diretamente.

O `POST /api/auth/sign-in/social` aceita **10 chamadas por minuto por IP** (a 11ª responde `429`). Banir um
usuário (`POST /api/auth/admin/ban-user`) **revoga as sessões na hora**; o cookie antigo passa a `401`. O
role só vem da allowlist **na criação** da conta: mudar a allowlist depois não altera contas existentes.

Cadastro só para e-mails em `allowed_emails`. Fora da lista, o callback do OAuth redireciona com
`?error=unable_to_create_user` (mensagem em `signInErrorMessage`, `@myrooms/shared-types`).

### `GET /api/users/me`

Perfil do usuário logado + **cofre** (`encryptedPrivateKey`, `keySalt`, `keyParams`), usado para
desbloquear num aparelho novo. O cofre só abre com a frase-senha, que nunca sai do aparelho.
Campos do cofre vêm `null` enquanto o usuário não criou a frase-senha; `keyParams` também é `null`
em cofres anteriores ao ADR 007 (310.000 iterações).

```json
{
  "id": "…", "name": "…", "email": "…", "image": null, "role": "user",
  "publicKey": "<SPKI Base64>", "encryptedPrivateKey": "<iv||ct Base64>",
  "keySalt": "<Base64>", "keyParams": "pbkdf2-sha256$600000",
  "createdAt": "2026-12-05T12:00:00.000Z"
}
```

| Status | Quando                       |
| ------ | ---------------------------- |
| 200    | Perfil + cofre               |
| 401 / 403 | Sem sessão / banido       |
| 404    | Usuário da sessão não existe mais (`NOT_FOUND`) |

### `POST /api/users/me/keys`

Onboarding E2EE (passo 2 do registro). Recebe só material **público ou cifrado**:

```json
{
  "publicKey": "<SPKI Base64>", "encryptedPrivateKey": "<iv||ct Base64>",
  "keySalt": "<Base64>", "keyParams": "pbkdf2-sha256$600000"
}
```

Validado em duas camadas, as mesmas do cliente: Zod (formato) e `validateKeyUpload` do
`@myrooms/crypto-core` (protocolo). A força da frase-senha não é conferível aqui (ela não é
enviada) — ADR 007.

| Status | Quando                                                                  |
| ------ | ----------------------------------------------------------------------- |
| 204    | Chaves gravadas                                                         |
| 400    | Corpo inválido (`VALIDATION_ERROR`, `details` = issues do Zod)          |
| 400    | Protocolo violado (`INVALID_KEYS`): chave pública que não é P-256, salt fora de 16–64 bytes, custo do KDF abaixo de 600.000, cofre de tamanho implausível |
| 401    | Sem sessão                                                              |
| 403    | Usuário banido (`BANNED`)                                               |
| 409    | O usuário já tem chaves (`KEYS_ALREADY_SET`). Trocar a identidade exige fluxo de reset |

### `/api/account/sessions`

Aparelhos conectados à conta. Cada item: `{ id, current, ipAddress, userAgent, createdAt,
lastSeenAt, expiresAt }`. **O token da sessão nunca vai na resposta** (ele é o cookie).
Ordem: a atual primeiro, depois por `lastSeenAt` (mais recente antes). Expiradas não aparecem.

- `ipAddress`: o IP que o server viu, com `::ffff:` retirado de IPv4. O adaptador do Better Auth
  entrega a ele o IP que o Fastify resolveu (conexão, ou o cliente informado pelo proxy com
  `TRUST_PROXY=true`); um `X-Forwarded-For` forjado por um cliente comum não vale. Atrás de proxy
  sem `TRUST_PROXY`, todos aparecem com o IP do proxy.
- `lastSeenAt` é o `updated_at` da sessão, atualizado no máximo **uma vez por hora** (`session.updateAge`).

| Status | Quando |
| ------ | ------ |
| 200 / 204 | Listou / encerrou |
| 401 | Sem sessão |
| 404 | `DELETE :id` de sessão inexistente, mal formada **ou de outra pessoa** (`NOT_FOUND`, igual nos três) |
| 409 | `DELETE :id` da sessão do próprio cookie (`CANNOT_REVOKE_CURRENT`): para sair, use o sign-out |

### `PUT /api/users/me/vault`

Troca da frase-senha. Corpo **estrito**: `{ currentEncryptedPrivateKey, encryptedPrivateKey, keySalt,
keyParams }`; a chave pública não faz parte e qualquer campo a mais é recusado. Gerado no cliente
por `changePassphrase` (`@myrooms/crypto-core`).

| Status | Quando |
| ------ | ------ |
| 204 | Cofre trocado (a chave pública fica igual) |
| 400 | `VALIDATION_ERROR` (corpo inválido ou com campo a mais); `INVALID_KEYS` (custo do KDF < 600.000, salt fora de 16–64 bytes, cofre de tamanho implausível) |
| 401 / 403 | Sem sessão / banido |
| 409 | `KEYS_NOT_SET` (ainda sem cofre); `VAULT_CHANGED` (`currentEncryptedPrivateKey` não é mais o cofre gravado: outro aparelho trocou antes) |
| 429 | Mais de 5 tentativas por minuto |

### `/api/admin/allowlist`

Quem pode **criar conta**. Remover um e-mail tira o convite, mas **não** apaga nem bane uma conta
que já existe (isso é do plugin admin do Better Auth).

| Status | Quando                                                                  |
| ------ | ----------------------------------------------------------------------- |
| 400    | `POST` com corpo inválido (`VALIDATION_ERROR`). O e-mail é normalizado (espaços, maiúsculas) antes de validar |
| 401 / 403 | Sem sessão / usuário sem role `admin` (`FORBIDDEN`)                  |
| 404    | `DELETE` de id inexistente ou inválido (`NOT_FOUND`)                    |
| 409    | `POST` de e-mail já na lista (`EMAIL_ALREADY_ALLOWED`); `DELETE` do próprio e-mail (`CANNOT_REMOVE_SELF`, evita trancar o painel) |

## Formato de erro (todas as rotas)

```json
{ "error": { "code": "UNAUTHORIZED", "message": "UNAUTHORIZED", "details": "opcional" } }
```

`apiErrorSchema` em `shared-types`. Erros inesperados viram `500 INTERNAL_ERROR` sem stack nem
detalhes (só no log). Rota inexistente: `404 NOT_FOUND`.

## Segurança transversal

| Controle            | Onde / valor                                                                    |
| ------------------- | ------------------------------------------------------------------------------- |
| CORS                | Só `CORS_ORIGINS`, com `credentials`                                            |
| Cabeçalhos          | `@fastify/helmet` (nosniff, frame-deny, HSTS em HTTPS, CSP padrão)              |
| Limite global       | `RATE_LIMIT_PER_MINUTE` por IP (padrão 300), estado no Valkey. `/health` e `/api/auth/*` ficam fora |
| Limite de auth      | Limitador do Better Auth: 100 req/min; `/sign-in/social` 10 req/min             |
| IP do cliente       | `TRUST_PROXY=true` só atrás de proxy confiável (senão `X-Forwarded-For` é ignorado) |
| Corpo máximo        | 1 MiB (anexos nunca passam pelo server: Presigned URLs)                         |
| Cookies de sessão   | `httpOnly`, `sameSite=lax`, `secure` em HTTPS                                   |

## WebSocket `/ws`

Handshake:

1. **Origin**: se presente, precisa estar em `CORS_ORIGINS` ou ser `NATIVE_WS_ORIGIN`
   (`myrooms-mobile://app`, em `shared-types`). Isso protege contra Cross-Site WebSocket Hijacking
   (o handshake leva o cookie de sessão). O desktop (Node) não envia `Origin`. O React Native
   envia sempre uma (por padrão a URL do server), então o app mobile declara `NATIVE_WS_ORIGIN`
   (`nativeSocketHeaders`, em `client-core`); nenhuma página web consegue enviá-la, porque o
   navegador só manda a origem da própria página.
2. **Sessão** pelo cookie do Better Auth.
3. Usuário **banido** é recusado.

Códigos de fechamento:

| Código | Motivo                                    |
| ------ | ----------------------------------------- |
| 4401   | `UNAUTHORIZED`: sem sessão no handshake   |
| 4401   | `SESSION_REVOKED`: a sessão do socket foi encerrada (`DELETE /api/account/sessions`); o cliente vai ao login, sem reconectar |
| 4403   | `ORIGIN_NOT_ALLOWED` ou `BANNED`. `BANNED` também é enviado, na hora, aos sockets abertos de quem um admin acabou de banir |

O cliente pode enviar logo após o `open`: o server guarda as mensagens que chegam durante a
validação da sessão e as processa em ordem quando ela termina.

Mensagens são JSON validados por `clientWsEventSchema` (cliente → server) e
`serverWsEventSchema` (server → cliente). Implementados: `ping` → `pong` (renova o prazo da presença no
Valkey **sem mudar o status**), `presence.set`, `message.send` e `typing`. Eventos do servidor já emitidos pelas features (veja abaixo). Payload máximo: 512 KiB.

### Mensagens (WebSocket)

O texto nunca passa pelo servidor: ele recebe só `ciphertext` e `iv` (AES-256-GCM) e a versão da chave.

| Evento | Direção | Quando |
| ------ | ------- | ------ |
| `message.send { id, roomId, keyVersion, ciphertext, iv, attachmentKey?, attachmentMetaEncrypted? }` | cliente → server | enviar; o `id` é escolhido pelo cliente (UUID), então reenviar é idempotente. Anexo: os dois campos juntos ou nenhum (`attachmentKey` = a chave emitida por `POST /api/storage/presign` a quem envia, para esta sala; o objeto precisa estar no bucket com o tamanho pedido; cada chave serve a uma mensagem só; metadados cifrados até 2 KB) |
| `message.new { message }` | server → membros | gravada; vai a **todos** os aparelhos de todos os membros, inclusive de quem enviou. Retentativa do mesmo `id` devolve o `message.new` só a quem enviou |
| `typing { roomId }` | cliente → server | está digitando; sem resposta nem erro para quem não é membro |
| `typing { roomId, userId }` | server → outros membros | no máximo um por pessoa e sala a cada 2 s; quem digita não recebe; nada é gravado |
| `call.updated { roomId, participants }` | server → membros | quem está na chamada da sala mudou (vem do webhook do LiveKit); `participants` vazio = a chamada acabou |
| `call.ended { roomId, reason }` | server → membros | o servidor encerrou a chamada da sala (só se havia uma): `reason` = `key_rotated` (rotação da chave; vai também a quem saiu do grupo) ou `room_deleted`. O LiveKit é chamado com 3 tentativas (200 ms); se falhar, erro no log e a operação da sala termina mesmo assim |
| `error { code }` | server → quem enviou | `INVALID_EVENT` (corpo fora do schema), `INVALID_MESSAGE` (`id` já usado por outra pessoa ou sala), `INVALID_ATTACHMENT` (chave que o servidor não emitiu a quem envia para esta sala, já usada, ou objeto ausente ou de outro tamanho), `NOT_FOUND` (não é membro), `STALE_KEY_VERSION` (+ `currentKeyVersion`), `NOT_FRIENDS` (DM sem amizade), `RATE_LIMITED` (mais de 20 envios em 10 s) |

### Eventos de amizade (servidor → cliente)

Enviados a **todos os aparelhos conectados** do usuário certo; quem está offline não recebe (a
`GET /api/friends` traz o estado ao reconectar).

| Evento | Quando | Quem recebe |
| ------ | ------ | ----------- |
| `friendship.update { friendship }` | pedido criado (`pending`) | o destinatário |
| `friendship.update { friendship }` | pedidos cruzados viram `accepted` | os dois |
| `friendship.update { friendship }` | o destinatário aceita | quem pediu |
| `friendship.removed { friendshipId }` | amizade desfeita, pedido cancelado por quem enviou, ou **bloqueio** | o outro lado (o bloqueado só vê a amizade sumir) |

Não geram evento: recusar, apagar um pedido recebido e desbloquear.

### Presença

A presença é **do usuário**, não do aparelho: `online` enquanto houver pelo menos uma conexão. O estado
fica no Valkey (`presence:<userId>` = `online` | `away`, TTL de 60 s renovado pelo `ping`); `offline` é a
ausência da chave. Só **amigos aceitos** recebem a presença de alguém.

| Evento | Direção | Quando |
| ------ | ------- | ------ |
| `presence.set { status: 'online' \| 'away' }` | cliente → server | o usuário escolhe o status (`offline` é recusado com `INVALID_EVENT`; repetir o mesmo status não gera evento) |
| `presence.update { userId, status }` | server → amigos | o usuário **conectou o primeiro** aparelho (`online`), mudou o status (`online`/`away`) ou **fechou o último** (`offline`). Segundo aparelho e fechar um dos aparelhos não geram evento |
| `presence.update { userId, status }` | server → o próprio usuário | **retrato inicial** a cada conexão: um evento por amigo que está `online` ou `away` (offline não é enviado) |
| `presence.update { userId, status }` | server → os dois | ao virarem amigos (aceite ou pedidos cruzados), cada um recebe a presença do outro se não estiver offline |

Depois de desfazer a amizade ou bloquear, a presença deixa de chegar. As mensagens de uma conexão são
processadas **em ordem, uma por vez**: o `pong` só sai depois de tudo o que o cliente enviou antes dele.
