# ADR 013: E2EE de mídia das chamadas (chave derivada da RoomKey, PBKDF2 no cliente)

- Status: aceita
- Data: 2026-12-13

## Contexto

A Fase 4 entrega voz, vídeo e compartilhamento de tela por um LiveKit (SFU) próprio, sem que o servidor
ou o SFU vejam a mídia. Spec: [`chamadas.md`](../specs/chamadas.md). Base: ADR
[002](002-e2ee-key-management.md) e [011](011-salas-e-chat-e2ee.md) (RoomKey por versão).

## Decisão

1. **Chave da chamada = HKDF-SHA256(RoomKey da versão atual)**, sem sal, `info =
   myrooms:call:v1:<roomId>:<keyVersion>`, 32 bytes (`deriveCallKey`, `crypto-core`). Todos os aparelhos
   da sala chegam nos mesmos bytes sem trocar nada novo; quem não tem a versão não deriva a chave. A
   chave só existe em memória e é zerada no fim da chamada. Nada disso passa pelo servidor nem pelo SFU.
2. **Cifra de quadros** por *insertable streams* (livekit-client no desktop; E2EE nativo do WebRTC no
   celular, `@livekit/react-native`), com a chave como **chave compartilhada** da sala. Sem E2EE ativo
   a chamada não começa.
3. **Interoperabilidade (achado do primeiro teste real):** o WebRTC nativo do celular deriva a chave de
   quadros com **PBKDF2** e o `RNKeyProvider` não deixa trocar. O `ExternalE2EEKeyProvider.setKey` do
   `livekit-client` com bytes usa **HKDF**. Com a mesma chave e derivações diferentes, cada lado via o
   outro como `sem chave`. O desktop importa os mesmos 32 bytes como material **PBKDF2**
   (`raw-key-provider.ts`), igual ao nativo. Quem mudar o provedor de chaves de um lado deve conferir o
   outro.
4. **Token de entrada** (JWT do LiveKit) só para membros, com validade de 120 s, `roomJoin` só da sala
   pedida e sem canal de dados. O **webhook** assinado é a fonte da verdade de quem está na chamada.
5. **Rotação ou remoção** de membro encerra a chamada (`call.ended`, `key_rotated`/`room_deleted`):
   não há rotação suave de chave no meio da chamada (decisão A1).
6. **Falha de cifra nunca mostra mídia**: quem não decifra aparece como `sem chave` (texto), sem imagem
   nem som.

## Consequências

- Em produção, `infra/livekit.yaml` precisa apontar o webhook para a URL pública da API
  (`https://<dominio>/api/calls/webhook`) e usar as chaves de produção (Fase 5, D3).
- Compartilhar o áudio do sistema só no Windows (Electron 45); macOS e Linux compartilham só vídeo.
  O Android compartilha só vídeo (sem captura de áudio de reprodução).
