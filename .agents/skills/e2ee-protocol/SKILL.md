---
name: e2ee-protocol
description: Especificação do protocolo de criptografia ponta a ponta do myrooms (PIN mestre com PBKDF2-SHA256 310.000 iterações, identidade ECDH P-256, RoomKey AES-256-GCM com IV de 12 bytes selada por ECIES, anexos cifrados e E2EE de mídia no LiveKit) e como usar @myrooms/crypto-core. Use sempre que tocar em chaves, mensagens, anexos, salas ou chamadas.
---

# Skill: protocolo E2EE (v1)

Implementação de referência: `packages/crypto-core/src/` (Web Crypto API). **Não reimplemente** primitivas em apps.
Constantes: `packages/crypto-core/src/constants.ts`. Decisão: `.agents/ADR/002-e2ee-key-management.md`.

## Primitivas

| Uso                         | Algoritmo                                   | Parâmetros                               |
| --------------------------- | ------------------------------------------- | ---------------------------------------- |
| PIN mestre → KEK            | **PBKDF2-HMAC-SHA256**                      | **310.000 iterações**, salt aleatório 16 bytes, saída AES-256-GCM não extraível |
| Identidade do usuário       | **ECDH P-256**                              | pública SPKI/Base64; privada PKCS#8      |
| Cifra simétrica             | **AES-256-GCM**                             | **IV aleatório de 12 bytes** por operação, tag 128 bits |
| Selagem da RoomKey          | ECIES: ECDH P-256 efêmero + HKDF-SHA256 + AES-256-GCM | info `myrooms/v1/room-key-wrap`, salt = pública efêmera |
| Encoding em trânsito/banco  | Base64 padrão                               | —                                        |

## Hierarquia de chaves

```text
PIN mestre (só na cabeça do usuário)
  └─ PBKDF2(PIN, key_salt, 310k) ──► KEK  (memória, não extraível)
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
| `users.encrypted_private_key`| `iv(12) ‖ AES-GCM(KEK, pkcs8) ‖ tag(16)`                           |
| `room_members.encrypted_room_key` | `version(1)=0x01 ‖ ephemeralPubRaw(65) ‖ iv(12) ‖ ct+tag` (AAD = byte de versão) |
| `messages.iv` / `messages.ciphertext` | IV de 12 bytes / `AES-GCM(RoomKey, utf8(json))` com tag |

## Fluxos

### Onboarding (primeiro dispositivo)
```ts
import * as c from '@myrooms/crypto-core';
const salt = c.generateSalt();
const kek = await c.deriveKeyFromPin(pin, salt);
const identity = await c.generateIdentityKeyPair();
await api.uploadKeys({
  publicKey: await c.exportPublicKey(identity.publicKey),
  encryptedPrivateKey: await c.encryptPrivateKey(identity.privateKey, kek),
  keySalt: c.toBase64(salt),
});
```

### Novo dispositivo (sincronia Desktop ⇄ Mobile)
```ts
const me = await api.me();                       // encryptedPrivateKey + keySalt
const kek = await c.deriveKeyFromPin(pin, c.fromBase64(me.keySalt));
const privateKey = await c.decryptPrivateKey(me.encryptedPrivateKey, kek); // falha = PIN errado
```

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
1. `fileKey = generateAesKey()`; cifra o arquivo com `encryptBytes(fileKey, bytes)` → `iv ‖ ct`.
2. `presignPut({ roomId, size })` → `PUT` direto no bucket.
3. Meta `{ name, mime, size, iv, fileKey: base64(exportAesKey(fileKey)) }` → `encryptText(roomKey, json)` → `attachmentMetaEncrypted`.

### Mídia (LiveKit)
Use `ExternalE2EEKeyProvider` + worker E2EE do `livekit-client`; material de chave = bytes da RoomKey
(via `exportAesKey`, mantido só em memória). Mobile: `@livekit/react-native` com E2EE habilitado.

## Invariantes (verificar em review)

1. IV **nunca** reutilizado com a mesma chave (sempre `randomBytes(12)` — já feito pelo crypto-core).
2. Iterações PBKDF2 em produção **= 310.000** (só testes passam valor menor explicitamente).
3. Chaves privadas/RoomKeys/KEK nunca persistidas em claro, nunca logadas, nunca enviadas ao servidor.
4. Falha de decifragem = dado adulterado ou chave errada → mostrar erro, **nunca** fallback para plaintext.
5. Zere buffers sensíveis (`.fill(0)`) após uso quando você os exportar.
6. React Native: `install()` do `react-native-quick-crypto` antes de qualquer import que use `crypto.subtle` (feito em `apps/mobile/index.ts`).

## Rotação / remoção de membro

Remover membro ⇒ gerar **nova RoomKey**, selar para os membros restantes, mensagens novas usam a nova
chave (as antigas continuam com a anterior; guarde `keyVersion` quando a feature for implementada).

## Mudando o protocolo

Qualquer mudança em algoritmo, parâmetro ou formato: novo ADR, incrementar `PROTOCOL_VERSION`,
manter leitura do formato antigo, atualizar esta skill e os testes de `crypto-core`.
