---
name: e2ee-protocol
description: Especificação do protocolo de criptografia ponta a ponta do myrooms (frase-senha com PBKDF2-SHA256 600.000 iterações e parâmetros versionados, identidade ECDH P-256, RoomKey AES-256-GCM com IV de 12 bytes selada por ECIES, anexos cifrados e E2EE de mídia no LiveKit) e como usar @myrooms/crypto-core. Use sempre que tocar em chaves, mensagens, anexos, salas ou chamadas.
---

# Skill: protocolo E2EE (v1)

Implementação de referência: `packages/crypto-core/src/` (Web Crypto API). **Não reimplemente** primitivas em apps.
Constantes: `packages/crypto-core/src/constants.ts`. Decisão: `.agents/ADR/002-e2ee-key-management.md`.

## Primitivas

| Uso                         | Algoritmo                                   | Parâmetros                               |
| --------------------------- | ------------------------------------------- | ---------------------------------------- |
| Frase-senha → KEK           | **PBKDF2-HMAC-SHA256**                      | **600.000 iterações** (gravadas em `key_params`), salt aleatório 16 bytes, saída AES-256-GCM não extraível |
| Identidade do usuário       | **ECDH P-256**                              | pública SPKI/Base64; privada PKCS#8      |
| Cifra simétrica             | **AES-256-GCM**                             | **IV aleatório de 12 bytes** por operação, tag 128 bits |
| Selagem da RoomKey          | ECIES: ECDH P-256 efêmero + HKDF-SHA256 + AES-256-GCM | info `myrooms/v1/room-key-wrap`, salt = pública efêmera |
| Encoding em trânsito/banco  | Base64 padrão                               | —                                        |

## Hierarquia de chaves

```text
Frase-senha (só com o usuário; 12+ caracteres ou 6 palavras geradas)
  └─ PBKDF2(frase, key_salt, key_params) ──► KEK  (memória, não extraível)
        └─ AES-GCM ──► encrypted_private_key   (banco: users)
                         └─ chave privada ECDH P-256 (memória após desbloqueio)
                               └─ abre ──► encrypted_room_key (banco: room_members, 1 por membro)
                                             └─ RoomKey AES-256 (memória)
                                                   ├─ cifra mensagens  → messages.ciphertext + iv
                                                   ├─ cifra metadados de anexo → attachment_meta_encrypted
                                                   └─ deriva chave de mídia LiveKit (Insertable Streams)
                                             FileKey AES-256 aleatória por anexo (vai dentro do meta cifrado)
                                                   └─ cifra o arquivo → blob no S3 (attachment_key)
```

## Formatos (versão 1)

| Campo                        | Formato binário (antes do Base64)                                 |
| ---------------------------- | ----------------------------------------------------------------- |
| `users.public_key`           | SPKI DER da chave pública P-256                                    |
| `users.key_salt`             | 16 bytes aleatórios                                                |
| `users.key_params`           | texto `pbkdf2-sha256$600000` (nulo = cofre antigo, 310.000)        |
| `users.encrypted_private_key`| `iv(12) ‖ AES-GCM(KEK, pkcs8) ‖ tag(16)`                           |
| `room_members.encrypted_room_key` | `version(1)=0x01 ‖ ephemeralPubRaw(65) ‖ iv(12) ‖ ct+tag` (AAD = byte de versão) |
| `messages.iv` / `messages.ciphertext` | IV de 12 bytes / `AES-GCM(RoomKey, utf8(json))` com tag |

## Fluxos

### Onboarding (primeiro dispositivo)
```ts
import * as c from '@myrooms/crypto-core';
// Força da frase: c.validatePassphrasePair(frase, confirmação) — única regra só do cliente (ADR 007).
// Gerador: c.generatePassphrase() → 6 palavras, 66 bits.
const bundle = await c.createIdentityBundle(passphrase); // salt + KEK + identidade + cofre
await api.uploadKeys(bundle.upload); // { publicKey, encryptedPrivateKey, keySalt, keyParams }
// O servidor confere com c.validateKeyUpload (P-256, salt, custo ≥ 600.000, tamanho do cofre).
```

### Novo dispositivo (sincronia Desktop ⇄ Mobile)
```ts
const me = await api.fetchMe();                  // GET /api/users/me: cofre + keyParams
const privateKey = await c.unlockIdentity(passphrase, me); // falha = frase-senha errada
```

### Trocar a frase-senha
```ts
const me = await api.fetchMe();
// Lança PassphraseChangeError: WRONG_CURRENT | WEAK_NEW | SAME_AS_CURRENT (message pronta para a tela).
const next = await c.changePassphrase({ current, next: nova, vault: me });
await api.changeVault(next); // PUT /api/users/me/vault; 409 VAULT_CHANGED se outro aparelho trocou antes
```
Só o cofre é re-cifrado (salt novo, KEK nova, parâmetros atuais). **A chave privada e a pública não
mudam**, então os envelopes das RoomKeys continuam válidos e nenhum outro aparelho precisa de nada:
todos abrem o cofre novo com a frase nova. O corpo do `PUT` é estrito (sem `publicKey`) e leva
`currentEncryptedPrivateKey`, que o servidor compara com o cofre gravado antes de trocar.

### Criar sala / adicionar membro
```ts
const roomKey = await c.generateAesKey();
const members = await Promise.all(users.map(async (u) => ({
  userId: u.id,
  encryptedRoomKey: await c.sealRoomKey(roomKey, await c.importPublicKey(u.publicKey)),
})));
await api.createRoom({ type, name, members }); // inclui o próprio criador
```

### Mensagem
```ts
const { iv, ciphertext } = await c.encryptText(roomKey, JSON.stringify({ text }));
// receber:
const body = JSON.parse(await c.decryptText(roomKey, { iv, ciphertext }));
```

### Anexo
Um anexo por mensagem; o arquivo inteiro é cifrado de uma passada (limite 100 MiB, `MAX_ATTACHMENT_BYTES`).
Use as funções do `crypto-core` (`attachment-crypto`):
1. `presignPut({ roomId, size: bytes.length + 28 })` (`ATTACHMENT_BLOB_OVERHEAD_BYTES`): devolve a URL e a
   `attachmentKey` opaca (`rooms/<roomId>/<uuid>`), que entra no AAD do blob.
2. `fileKey = generateAesKey()` (exportável, porque vai nos metadados) e
   `blob = encryptAttachment(fileKey, { roomId, attachmentKey }, bytes)`: IV novo, **AAD**
   `myrooms:file:v1:<roomId>:<attachmentKey>`, `blob = iv(12) ‖ ct`. `PUT` do blob direto no bucket.
3. Metadados: `attachmentMetaEncrypted = encryptAttachmentMeta(roomKey, { roomId, keyVersion, senderId, attachmentKey }, { name, mime, size, fileKey })`:
   JSON `{ v:1, name, mime, size, fileKey }` com **AAD** `myrooms:att-meta:v1:<roomId>:<keyVersion>:<senderId>:<attachmentKey>`
   (até 2048 caracteres; nome até 255).
4. Receber: `decryptAttachmentMeta(roomKey, contexto, encoded)` (RoomKey da versão da mensagem; a FileKey volta
   **não exportável**) → `presignGet` → baixar o blob → `decryptAttachment(fileKey, { roomId, attachmentKey }, blob)` →
   conferir que o tamanho claro bate com o `size` dos metadados.
Nunca persista a FileKey nem os bytes claros; o nome vindo dos metadados é saneado antes de ir ao disco.

### Mídia (LiveKit)
`deriveCallKey(roomKey, { roomId, keyVersion })` (`crypto-core`) devolve os 32 bytes da chave da
chamada: HKDF-SHA256 da RoomKey, `info = myrooms:call:v1:<roomId>:<keyVersion>`. Os bytes só vivem em
memória e são zerados no fim da chamada.

- **Desktop:** `livekit-client` com o worker E2EE; entregue a chave pelo `createRawKeyProvider`
  (`apps/desktop/.../raw-key-provider.ts`), que importa os bytes como material **PBKDF2**. O
  `ExternalE2EEKeyProvider.setKey(ArrayBuffer)` padrão usa HKDF e **não** interopera com o celular.
- **Mobile:** `@livekit/react-native` com `RNKeyProvider.setSharedKey(bytes)` (o nativo usa PBKDF2).
- Contexto e decisão: ADR [013](../../ADR/013-e2ee-de-midia-das-chamadas.md). Falha de cifra: mostrar
  `sem chave`, nunca a mídia.

## Invariantes (verificar em review)

1. IV **nunca** reutilizado com a mesma chave (sempre `randomBytes(12)` — já feito pelo crypto-core).
2. Cofres novos com PBKDF2 **≥ 600.000** iterações, gravadas em `key_params` e conferidas no servidor (só testes passam valor menor explicitamente, e nunca para o servidor).
3. Chaves privadas/RoomKeys/KEK nunca persistidas em claro, nunca logadas, nunca enviadas ao servidor.
4. Falha de decifragem = dado adulterado ou chave errada → mostrar erro, **nunca** fallback para plaintext.
5. Zere buffers sensíveis (`.fill(0)`) após uso quando você os exportar.
6. React Native: `install()` do `react-native-quick-crypto` antes de qualquer import que use `crypto.subtle` (feito em `apps/mobile/index.ts`).

## Rotação / remoção de membro

Adicionar **ou** remover membro ⇒ o admin gera uma **nova RoomKey** (`key_version` + 1), sela para
**todos** os membros da lista nova e envia tudo de uma vez em `PUT /api/rooms/:id/members` (o servidor
confere por comparação e troca atômica: `409 KEY_VERSION_CONFLICT` se a versão já mudou). Quem fica
mantém os envelopes das versões antigas (lê o histórico); quem entra recebe só a versão em que
entrou; quem sai perde os envelopes e deixa de receber as mensagens.

Mensagens: `encryptMessage(roomKey, { roomId, keyVersion, senderId }, text)` e
`decryptMessage(...)` do `@myrooms/crypto-core`. O AAD (`myrooms:msg:v1:<roomId>:<keyVersion>:<senderId>`)
amarra a mensagem à sala, à versão e ao remetente; o texto claro é `{"text":"..."}` (até 4.000 caracteres).

## Mudando o protocolo

Qualquer mudança em algoritmo, parâmetro ou formato: novo ADR, incrementar `PROTOCOL_VERSION`,
manter leitura do formato antigo, atualizar esta skill e os testes de `crypto-core`.
