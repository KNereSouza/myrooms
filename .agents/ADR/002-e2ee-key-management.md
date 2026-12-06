# ADR 002 — Gestão de chaves E2EE (PIN mestre + ECDH P-256 + AES-256-GCM)

- **Status:** Aceito · parcialmente substituído pelo [ADR 007](007-frase-senha-e-kdf-versionado.md) (nome "frase-senha", mínimo 12, 600.000 iterações, `key_params`)
- **Data:** 2026-11-28

## Contexto

Requisitos: (1) servidor Zero-Knowledge para mensagens, anexos e mídia; (2) usuário usa Desktop e
Mobile e precisa ler o histórico em ambos sem transferência manual de chaves; (3) primitivas
disponíveis em browser, Electron, Node e React Native sem dependências nativas exóticas.

## Decisão

1. **Web Crypto API** como única interface criptográfica (`crypto.subtle`), implementada em `packages/crypto-core`. No React Native, polyfill `react-native-quick-crypto`.
2. **Identidade:** par ECDH P-256 por usuário. Pública em `users.public_key` (SPKI).
3. **Sincronia multi-dispositivo:** a chave privada é cifrada no cliente com uma **KEK derivada de um PIN mestre** via **PBKDF2-SHA256, 310.000 iterações** (recomendação OWASP), salt de 16 bytes, e armazenada em `users.encrypted_private_key` + `users.key_salt`. O servidor nunca vê PIN, KEK ou chave privada.
4. **Salas:** cada sala tem uma **RoomKey AES-256-GCM** aleatória. Para cada membro, a RoomKey é selada com **ECIES** (ECDH P-256 efêmero → HKDF-SHA256 → AES-256-GCM) e gravada em `room_members.encrypted_room_key`. Selar só exige a chave pública do destinatário.
5. **Cifra de conteúdo:** AES-256-GCM, **IV aleatório de 12 bytes** por operação, tag de 128 bits.
6. **Mídia:** E2EE do LiveKit (Insertable Streams) com chave derivada da RoomKey.
7. Formato binário versionado (`PROTOCOL_VERSION = 1`, primeiro byte do envelope, autenticado como AAD).

## Alternativas consideradas

- **Signal Protocol / MLS:** forward secrecy e pós-comprometimento superiores, mas complexidade muito maior e bibliotecas nativas por plataforma. Reavaliar para v1.x (MLS é o candidato natural para grupos).
- **Argon2id** para o PIN: mais resistente a GPU, porém indisponível na Web Crypto API padrão; exigiria WASM/nativo por plataforma. Possível migração futura (novo ADR + versão).
- **X25519/Ed25519:** suporte na Web Crypto ainda irregular entre runtimes (especialmente RN). P-256 é universal.

## Consequências

- ✅ Login em novo dispositivo = SSO + PIN; histórico legível em todos os dispositivos.
- ✅ Servidor comprometido não revela conteúdo.
- ⚠️ **Sem forward secrecy**: vazamento de uma RoomKey expõe o histórico da sala cifrado com ela. Mitigação: rotação de RoomKey ao remover membros.
- ⚠️ A segurança do backup da chave privada depende da força do PIN contra ataque offline caso o banco vaze. Exigir PIN ≥ 6 caracteres (validado) e incentivar passphrase; rate-limit não ajuda contra ataque offline.
- ⚠️ PIN esquecido = perda de acesso ao histórico (por design). Fluxo de reset gera nova identidade e exige re-convite às salas.
- ⚠️ Metadados (quem fala com quem, quando, tamanhos) **não** são ocultados.
