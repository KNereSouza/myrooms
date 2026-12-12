# ADR 011: Salas e chat E2EE (RoomKey por versão e rotação)

- Status: aceita
- Data: 2026-12-06

## Contexto

A Fase 2 entrega salas (DM e grupo) e chat de texto, mantendo o servidor sem acesso ao conteúdo.
Spec: [`salas-chat.md`](../specs/salas-chat.md).

## Decisão

1. **RoomKey (AES-256) por `key_version`**, gerada no cliente e selada (ECIES) para cada membro: um
   envelope por (sala, membro, versão) em `room_key_envelopes`. Quem fica mantém as versões antigas;
   quem entra recebe só a versão em que entrou; quem sai perde o acesso.
2. **Rotação por quem criou o grupo**, ao adicionar **ou** remover membros: chave nova, selada para
   todos, enviada de uma vez. O servidor confere `keyVersion = atual + 1` por comparação e troca
   atômica e que os envelopes cobrem exatamente a lista nova; não vê o conteúdo dos envelopes.
3. **Mensagem** com AES-256-GCM, IV de 12 bytes e **AAD** `myrooms:msg:v1:<roomId>:<keyVersion>:<senderId>`;
   o `id` é escolhido pelo cliente (UUID), então reenviar é idempotente. Texto claro `{"text":...}`.
4. **Só amigos aceitos** entram em DMs e grupos (2 a 50 membros); a DM é única por par (`dm_pair_key`).
5. **Tempo real** pelo WebSocket existente: `message.send` → `message.new` a todos os membros,
   `typing`, `room.created/updated/removed`. O servidor não devolve o id num `error`, então o cliente
   mantém uma fila de envios sem resposta (o erro vale para o mais antigo).
6. **Histórico paginado** por cursor (`before`); não lidas por `last_read_at` (contador até 99).
7. **Chaves e texto decifrado só em memória** (store de chat), apagados no `lock()`; nada de cache
   em disco (S4). Sem fila de envio offline: sem conexão a mensagem vira `falhou` com tentar de novo (S5).
8. **Lógica nos pacotes compartilhados**: `crypto-core` (cifra de mensagens), `client-core` (API, store
   de chat e view-model), `ui` e `ui-native` (componentes). As telas só ligam os stores.

## Consequências

- Remover alguém não dá acesso retroativo nem futuro; quem foi removido ainda lê o que já recebeu.
- Sair do grupo, transferir o admin, editar e apagar mensagens, reações e número de segurança das chaves
  ficam para depois (S1, S2, S3). Exceção posterior: o admin **exclui** o grupo (`DELETE`, sem
  rotação de chave, apaga tudo por cascata e avisa todos com `room.removed`).
- Duas pessoas podem pedir rotação ao mesmo tempo: a segunda recebe `KEY_VERSION_CONFLICT` e o cliente
  busca tudo de novo.
