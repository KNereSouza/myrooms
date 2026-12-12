# Spec: Salas e chat E2EE (Fase 2 do roadmap)

> Status: **rascunho** (aguardando aprovação). Regra: `.agents/rules/testing-workflow.md` (TDD
> estrito, honeycomb). Roadmap: `v0.1-roadmap.md`, Fase 2. Segurança: `security-e2ee.md` e skill
> `e2ee-protocol`. Navegação: `navegacao.md` (onde cada tela mora).

## Objetivo

Duas ou mais pessoas conversam em **DMs** e **grupos**, entre desktop e celular, em tempo real e com
histórico. O servidor só guarda e entrega blobs cifrados: o banco nunca tem texto claro, e a chave de
cada sala só existe selada para cada membro.

## Decisões já tomadas

| # | Decisão | Valor |
| - | ------- | ----- |
| R1 | Quem entra numa sala | **Só amigos aceitos.** DM só entre amigos; num grupo, quem cria ou adiciona precisa ser amigo de cada pessoa que entra |
| R2 | Remoção de membro (D4) | **Rotaciona a chave:** nova `key_version`; quem sai não lê mensagens novas |
| R3 | Entrada de membro | **Só dali em diante:** adicionar também rotaciona; a pessoa nova só abre mensagens da versão em que entrou |

## Modelo de chaves

- Cada sala tem uma **RoomKey** (AES-256) por **versão** (`key_version`, começa em `1`). A RoomKey é
  gerada no cliente e selada (ECIES, `sealRoomKey`) para a chave pública de cada membro.
- **Um envelope por (sala, membro, versão).** Quem fica na sala mantém os envelopes das versões
  antigas (para ler o histórico). Quem entra recebe só a versão em que entrou; quem sai perde o acesso
  (os envelopes dele são apagados e o servidor deixa de entregar).
- **Rotação** (adicionar ou remover membros): o **dono** gera a RoomKey nova, sela para **todos** os
  membros da lista nova e envia tudo de uma vez. O servidor confere por **comparação e troca atômica**
  (`keyVersion` enviada = atual + 1), e que a lista de envelopes cobre **exatamente** os membros novos.
  O servidor **não consegue** conferir o conteúdo dos envelopes (só o formato e o tamanho).
- **Mensagem:** `AES-256-GCM` com a RoomKey da versão, IV aleatório de 12 bytes e **dados adicionais
  autenticados (AAD)** `myrooms:msg:v1:<roomId>:<keyVersion>:<senderId>`. O servidor não consegue
  mover uma mensagem para outra sala, trocar de remetente ou de versão sem quebrar a verificação.
  O texto claro é `{"text": "..."}` em UTF-8 (JSON, para ganhar campos nas Fases 3 e 4); até 4.000
  caracteres.
- Quem escolhe o `id` da mensagem é o **cliente** (UUID), então reenviar é idempotente.
- Não há verificação de identidade das chaves públicas (o servidor poderia trocar a chave de um
  amigo ao entregar): fica para depois (ver "Fora de escopo").

## Regras de domínio

- **DM:** exatamente 2 membros, nunca muda de membros, uma por par de pessoas (pedir de novo devolve a
  existente). Só envia mensagem enquanto são amigos (`403 NOT_FRIENDS` se a amizade acabou ou há
  bloqueio); o histórico continua legível.
- **Grupo:** 2 a 50 membros, com nome (1 a 100). O **dono** (quem criou) adiciona e remove; não há
  transferência de dono nem "sair do grupo" nesta fase (ver "Fora de escopo").
- **Pertencimento é checado em toda rota e evento**: quem não é membro recebe `404 NOT_FOUND` (igual a
  sala inexistente, para não revelar que ela existe).
- **Histórico de quem entrou depois:** o servidor só devolve mensagens com `key_version` ≥ a primeira
  versão a que a pessoa tem envelope.
- **Mensagens novas** só são aceitas na **versão atual** da sala. Se a chave girou no meio do envio, o
  servidor recusa com o número atual e o cliente refaz com a versão nova.
- **Não lidas:** cada membro tem um marcador de leitura; a lista traz a contagem de mensagens de
  **outras pessoas** depois dele (limitada a `99`).

## Comportamento (a spec)

Cada linha vira pelo menos um teste. `S.` server (integração), `C.` crypto-core, `L.` lógica de
cliente (`client-core`), `U.` interface (story e à mão).

### Criar sala (`POST /api/rooms`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 1 | S. Ana e Bia são amigas e têm cofre | Ana cria uma DM com envelopes para as duas | `201`; sala `type: dm`, `keyVersion: 1`, `name: null`; as duas são membros e cada uma tem o seu envelope v1 |
| 2 | S. Ana e Bia já têm uma DM | Ana (ou Bia) pede a DM de novo | `200` com a sala **existente**; nenhum envelope novo é gravado |
| 3 | S. Ana e Bia pedem a DM ao mesmo tempo | duas requisições simultâneas | uma `201`, a outra `200` com a mesma sala; só uma sala no banco (índice único do par) |
| 4 | S. Ana e Caio **não** são amigos (nem pedido pendente) | Ana cria DM com Caio | `403 NOT_FRIENDS`; nada é criado |
| 5 | S. Ana bloqueou Dani (ou Dani a bloqueou) | criar DM | `403 NOT_FRIENDS` |
| 6 | S. Ana é amiga de Bia e Edu | cria grupo "casa" com envelopes para as três | `201`; `type: group`, `ownerId` = Ana, `keyVersion: 1`, três membros |
| 7 | S. Um dos convidados do grupo não é amigo de Ana | criar grupo | `403 NOT_FRIENDS`; nada é criado |
| 8 | S. Lista de envelopes sem a própria Ana | criar | `400 INVALID_MEMBERS` |
| 9 | S. Lista com membro repetido, DM com mais de 2, grupo sem nome ou com mais de 50 | criar | `400 VALIDATION_ERROR` |
| 10 | S. Um convidado ainda não criou o cofre (`publicKey` nula) | criar | `409 MEMBER_KEYS_NOT_SET`; nada é criado |
| 11 | S. Envelope fora do formato (não é Base64, tamanho diferente de 126 bytes) | criar | `400 INVALID_ENVELOPE` |
| 12 | S. Sem sessão / banido | criar | `401` / `403` |
| 13 | S. Ana cria 11 salas em um minuto | criar | a 11ª responde `429` |
| 14 | S. Sala criada | os outros membros estão conectados | cada um recebe `room.created` com a sala; quem criou **não** recebe |

### Listar e abrir (`GET /api/rooms`, `GET /api/rooms/:id`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 15 | S. Ana está em 3 salas, Bia em 1 | Ana lista | só as 3 dela, da mais recente (última mensagem ou criação) para a mais antiga |
| 16 | S. Cada sala | listar | traz `members` (id, nome, imagem), `keyVersion`, `unreadCount` e `lastMessageAt` (nulo se vazia); **nunca** envelope nem texto |
| 17 | S. DM | listar | `name` nulo (o cliente mostra o nome da outra pessoa) |
| 18 | S. Ana é membro | `GET /api/rooms/:id` | sala com `members` (incluindo `publicKey` de cada um, para selar a próxima chave) e `keys`: **os envelopes dela**, um por versão que ela pode abrir |
| 19 | S. Ana não é membro (ou a sala não existe, ou o id é inválido) | abrir | `404 NOT_FOUND`, igual nos três casos |
| 20 | S. Ana entrou na versão 2 de uma sala que está na 3 | abrir | `keys` tem as versões 2 e 3, **não** a 1 |

### Membros e rotação (`PUT /api/rooms/:id/members`)

Corpo `{ keyVersion, members: [{ userId, encryptedRoomKey }] }`: a lista **completa** dos membros
depois da mudança, com os envelopes da versão nova. O servidor calcula quem entrou e quem saiu.

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 21 | S. Grupo v1 com Ana (admin), Bia, Edu | Ana adiciona Caio (amigo dela), `keyVersion: 2`, envelopes para as quatro | `204`; sala na v2; Caio tem **só** o envelope v2; as demais têm v1 e v2 |
| 22 | S. Grupo v1 com Ana, Bia, Edu | Ana remove Edu, `keyVersion: 2`, envelopes para Ana e Bia | `204`; Edu deixa de ser membro e **perde** todos os envelopes; Ana e Bia têm v1 e v2 |
| 23 | S. Quem não é admin | tenta mudar os membros | `403 NOT_OWNER` (e `404` se nem é membro) |
| 24 | S. `keyVersion` diferente de atual + 1 (dois donos-clientes ou aparelhos em corrida) | enviar | `409 KEY_VERSION_CONFLICT` com a versão atual; nada muda |
| 25 | S. Lista de envelopes que não cobre exatamente os membros novos (falta alguém ou sobra) | enviar | `400 INVALID_MEMBERS`; nada muda |
| 26 | S. O admin some da lista | enviar | `400 INVALID_MEMBERS` |
| 27 | S. A pessoa nova não é amiga do admin | adicionar | `403 NOT_FRIENDS`; nada muda |
| 28 | S. A pessoa nova não tem cofre | adicionar | `409 MEMBER_KEYS_NOT_SET` |
| 29 | S. DM | tentar mudar membros | `400 NOT_A_GROUP` |
| 30 | S. Lista igual à atual (ninguém entra nem sai) | enviar | `400 INVALID_MEMBERS` (rotacionar sem mudar não existe nesta fase) |
| 31 | S. Mudança aplicada | quem entrou e quem ficou estão conectados | quem entrou recebe `room.created`; quem ficou, `room.updated { roomId }` (buscar chaves e membros de novo); quem saiu, `room.removed { roomId }` |
| 32 | S. Edu foi removido | tenta abrir, listar mensagens ou enviar | `404 NOT_FOUND` / sala some da lista; o WebSocket dele para de receber a sala |

### Excluir grupo (`DELETE /api/rooms/:id`)

Só o admin exclui, e só grupos. Excluir **não gira chave**: apaga a sala inteira para todo mundo
(membros, envelopes e mensagens, por cascata no banco). Adicionada depois do fechamento da fase,
a pedido (decisão S1, parte "excluir"; sair do grupo e trocar de admin seguem fora).

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 32a | S. Grupo com Ana (admin), Bia, Edu e mensagens | Ana exclui | `204`; sala, membros, envelopes e mensagens somem do banco |
| 32b | S. Bia é membro, mas não o admin | exclui | `403 NOT_OWNER`; nada muda |
| 32c | S. Quem nem é membro, ou id mal formado | exclui | `404 NOT_FOUND` (igual nos dois casos, sem revelar que a sala existe) |
| 32d | S. DM | tenta excluir | `400 NOT_A_GROUP` (DMs não se excluem) |
| 32e | S. Todos os membros conectados (inclusive outro aparelho do admin) | exclui | cada um recebe `room.removed { roomId }` |
| 32f | S. Grupo excluído | Bia abre, lista mensagens ou envia | `404 NOT_FOUND` / `NOT_MEMBER`; a sala some da lista |
| 32g | S. Sem sessão | exclui | `401` |

### Mensagens (WebSocket `/ws`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 33 | S. Ana e Bia na sala v1, Bia conectada | Ana envia `message.send { id, roomId, keyVersion: 1, ciphertext, iv }` | grava; Bia (e a própria Ana, em todos os aparelhos dela) recebe `message.new` com `senderId` e `createdAt` do servidor |
| 34 | S. Mesmo `id` reenviado pela mesma pessoa na mesma sala (retentativa) | enviar | **uma** só mensagem no banco; devolve de novo o mesmo `message.new` a quem enviou |
| 35 | S. `id` já usado por outra pessoa ou em outra sala | enviar | `error { code: 'INVALID_MESSAGE' }`; nada é gravado |
| 36 | S. Quem envia não é membro | enviar | `error { code: 'NOT_FOUND' }`; nada é gravado nem entregue |
| 37 | S. `keyVersion` diferente da atual | enviar | `error { code: 'STALE_KEY_VERSION', currentKeyVersion }`; nada é gravado |
| 38 | S. DM cuja amizade acabou | enviar | `error { code: 'NOT_FRIENDS' }` |
| 39 | S. Corpo inválido (`ciphertext` não Base64, maior que 16 KB, `iv` que não tem 12 bytes) | enviar | `error { code: 'INVALID_EVENT' }`; nada é gravado |
| 40 | S. Mais de 20 envios em 10 s por pessoa | enviar | `error { code: 'RATE_LIMITED' }` nos excedentes; os primeiros 20 valem |
| 41 | S. Ana envia com a conexão caindo | o `message.new` chega a ela depois de reconectar e buscar o histórico | a mensagem aparece **uma** vez (o cliente junta por `id`) |
| 42 | S. Banco | depois de várias mensagens | a coluna `ciphertext` não contém o texto enviado; só `ciphertext`, `iv`, `key_version` e metadados de roteamento |

### Histórico (`GET /api/rooms/:id/messages`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 43 | S. Sala com 120 mensagens | `?limit=50` | as 50 **mais novas**, da mais nova para a mais antiga, e `nextBefore` (cursor) |
| 44 | S. Com `before=<cursor>` | pedir a próxima página | as 50 anteriores, sem repetir nem pular nenhuma (mesmo com mensagens no mesmo instante) |
| 45 | S. Última página | pedir | `nextBefore: null` |
| 46 | S. `limit` acima de 100, zero ou `before` inválido | pedir | `400 VALIDATION_ERROR` |
| 47 | S. Caio entrou na v2 | pede o histórico | só mensagens de `keyVersion` ≥ 2 |
| 48 | S. Não é membro | pedir | `404 NOT_FOUND` |

### Digitando e leitura

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 49 | S. Ana e Bia na sala, Bia conectada | Ana envia `typing { roomId }` | Bia recebe `typing { roomId, userId: Ana }`; Ana não recebe; nada é gravado |
| 50 | S. Ana não é membro | envia `typing` | silêncio (nada é entregue, sem erro) |
| 51 | S. Ana manda `typing` 10 vezes em 1 s | enviar | só o primeiro é entregue a cada 2 s |
| 52 | S. Ana abriu a sala e leu | `PUT /api/rooms/:id/read` | `204`; `unreadCount` dela volta a 0; as das outras pessoas não mudam |
| 53 | S. Bia mandou 3 mensagens e Ana mandou 1 | Ana lista | `unreadCount` = 3 (as próprias não contam) |
| 54 | S. Mais de 99 não lidas | listar | `99` |
| 55 | S. Marcar leitura numa sala que não é dela | `PUT .../read` | `404 NOT_FOUND` |

### crypto-core

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 56 | C. RoomKey, `roomId`, `keyVersion`, `senderId`, texto | `encryptMessage` e `decryptMessage` | devolve o mesmo texto; o IV é novo a cada chamada |
| 57 | C. Mesmo ciphertext | abrir com outra sala, outra versão ou outro remetente | falha (AAD) |
| 58 | C. Ciphertext adulterado em 1 byte, ou chave errada | abrir | falha, sem devolver nada |
| 59 | C. Texto vazio, acentos, emoji, 4.000 caracteres | cifrar e abrir | idêntico; acima de 4.000 caracteres: erro antes de cifrar |
| 60 | C. Envelope da RoomKey | `openRoomKey` com a chave de outra pessoa | falha (já existe; a spec cobre o uso nas salas) |

### Lógica de cliente (`client-core`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 61 | L. Sala nova (DM e grupo) | `createRoom` | gera a RoomKey, sela para cada membro, envia; devolve a sala; erros viram mensagem na voz da marca |
| 62 | L. Sala aberta | `openRoom` | busca `keys`, abre os envelopes com a chave privada e guarda as RoomKeys **só em memória** por (sala, versão) |
| 63 | L. Envelope que não abre (adulterado) | `openRoom` | a sala fica "não foi possível abrir"; as demais seguem |
| 64 | L. Enviar | `send(text)` | cifra com a versão atual, manda pelo WS; a mensagem aparece **na hora** como `enviando` e vira `enviada` quando o `message.new` com o mesmo `id` chega |
| 65 | L. `STALE_KEY_VERSION` | enviar | busca as chaves de novo e reenvia **uma** vez; se falhar de novo, vira `falhou` com `[tentar de novo]` |
| 66 | L. Sem conexão ao enviar | enviar | `falhou` na hora; `[tentar de novo]` reenvia com o mesmo `id` |
| 67 | L. Chega `message.new` de outra pessoa | receber | decifra e acrescenta em ordem; se a sala não está aberta, só conta como não lida |
| 68 | L. Mensagem que não decifra (versão que não temos) | receber | aparece como `[mensagem ilegível]`; não quebra a lista |
| 69 | L. Histórico | rolar para cima | busca a página anterior (`before`), decifra e junta sem duplicar (por `id`) |
| 70 | L. Gente digitando | `typing` recebido | "Bia está digitando..." some após 4 s sem novo evento; o próprio envio de `typing` é limitado a 1 por 2 s |
| 71 | L. Adicionar ou remover membro | `changeMembers` | gera a RoomKey nova, sela para todos, envia; em `KEY_VERSION_CONFLICT` busca tudo de novo e avisa para tentar outra vez |
| 72 | L. `room.updated` / `room.removed` / `room.created` | receber | recarrega a sala, tira da lista, ou acrescenta |
| 73 | L. Sair da conta ou bloquear a chave | `lock` | todas as RoomKeys e o texto decifrado saem da memória |
| 74 | L. Nome da sala | `roomTitle` | DM: nome da outra pessoa; grupo: `name`; sala vazia de nome: "sem nome" |

### Interface (verificação por story e à mão)

| # | Regra |
| - | ----- |
| 75 | U. Lista de salas (desktop: seção `salas` da barra; mobile: aba Salas) com não lidas (`[3]`, `99+`) e, nas DMs, a presença da pessoa em texto |
| 76 | U. Chat: mensagens com remetente e hora, as próprias alinhadas de forma distinta **sem depender só de cor**, estado `enviando`/`falhou` em texto, "digitando..." e carregamento de histórico |
| 77 | U. Compositor: `Enter` envia, `Shift+Enter` quebra linha (desktop); botão `[enviar]`; limite de 4.000 caracteres com contador |
| 78 | U. "Conversar" na linha de cada amigo abre ou cria a DM |
| 79 | U. Nova sala (grupo): escolher amigos, nome, criar; gerenciar membros (dono): adicionar e remover com `tem certeza?` |
| 80 | U. Estados vazios e de carregamento: sem salas, sala sem mensagens, histórico carregando, falha de rede |
| 81 | U. Toda cor de estado tem rótulo em texto; o painel a11y do Storybook sem violações; chat é uma região `log` (leitores de tela anunciam mensagens novas) |
| 82 | U. Mobile: chat é tela da raiz (esconde as abas), `[voltar]`, teclado não cobre o compositor |

## Contrato

- **Rotas novas** (vão para `api.md` no mesmo PR de cada fase): `POST /api/rooms`, `GET /api/rooms`,
  `GET /api/rooms/:id`, `PUT /api/rooms/:id/members`, `PUT /api/rooms/:id/read`,
  `GET /api/rooms/:id/messages`.
- **WS cliente→servidor:** `message.send` (novo), `typing` (já existe no schema). **Servidor→cliente:**
  `message.new` (ganha `keyVersion`), `typing`, `room.created` (já existe), `room.updated` e
  `room.removed` (novos). Os eventos `room.subscribe` e `room.unsubscribe` **saem** do contrato
  (a entrega vai para todos os membros conectados, sem assinar sala; é o que dá as não lidas).
  Códigos de erro novos: `NOT_FOUND`, `NOT_FRIENDS`, `STALE_KEY_VERSION`, `RATE_LIMITED`,
  `INVALID_MESSAGE`.
- **Schemas** (`shared-types`): `roomSchema` ganha `keyVersion`; `roomMemberSchema` perde o envelope
  (que vai para `roomKeyEnvelopeSchema { roomId, userId, keyVersion, encryptedRoomKey }`);
  `createRoomInputSchema` (já existe) ganha o refinamento "o criador está na lista" e envelopes de
  126 bytes; `changeMembersInputSchema`; `roomSummarySchema` (lista), `roomDetailSchema` (membros com
  `publicKey` e `keys`); `encryptedMessageSchema` ganha `keyVersion`; `sendMessageInputSchema` ganha
  `id` e `keyVersion`, o limite de `ciphertext` cai para 16 KB; `messagesPageSchema`.
- **Banco (migration):** `rooms.key_version` (padrão 1) e `rooms.dm_pair_key` (texto, único e
  anulável: os dois ids ordenados, só nas DMs); tabela **`room_key_envelopes`** `(room_id, user_id,
  key_version, encrypted_room_key)` com chave primária composta; **remove**
  `room_members.encrypted_room_key` (não há dados: nenhuma sala existe ainda) e adiciona
  `room_members.last_read_at`; `messages.key_version` (obrigatória) e índice `(room_id, created_at,
  id)` para a paginação. A D4 do roadmap previa a coluna em `room_members`; com várias versões
  guardadas por membro, uma tabela de envelopes é o modelo certo (a decisão D4 é atualizada).
- **Impacto em E2EE:** nova seção em `security-e2ee.md` (envelopes por versão, rotação por CAS, AAD
  das mensagens, histórico só dali em diante) e na skill `e2ee-protocol` (formato da mensagem e do
  AAD). ADR 011 (modelo de chaves das salas). O servidor continua sem texto claro nem RoomKey.
- **Amigos:** nada muda no contrato (a lista já traz `publicKey`); a regra "só amigos" usa a
  amizade `accepted` e a ausência de bloqueio nos dois sentidos.

## Plano faseado (TDD)

Cada fase é um ciclo **vermelho → verde → refatora**, termina com `pnpm quality` verde e vira um PR
empilhado (merge de cima para baixo).

| Fase | Entrega | Testes (escritos primeiro) | Camada |
| ---- | ------- | -------------------------- | ------ |
| 1 | Migration (envelopes, `key_version`, `dm_pair_key`, `last_read_at`) + schemas de `shared-types` | `rooms-schema.int.spec.ts`, specs dos schemas | integração + unitário |
| 2 | Server: criar, listar, abrir sala; evento `room.created` (1 a 20) | `rooms.int.spec.ts` | integração |
| 3 | Server: `PUT /members` com rotação e eventos (21 a 32) | `room-members.int.spec.ts` | integração |
| 4 | Server: `message.send`, `message.new`, histórico paginado (33 a 48) | `messages.int.spec.ts`, `message-history.int.spec.ts` | integração |
| 5 | Server: `typing`, leitura e não lidas (49 a 55) | `typing-read.int.spec.ts` | integração |
| 6 | `crypto-core`: `encryptMessage`/`decryptMessage` com AAD (56 a 60) | `message-crypto.spec.ts` | unitário |
| 7 | `client-core`: cliente e store de salas, chaves em memória, store do chat, `roomTitle` (61 a 74) | specs próprios | unitário |
| 8 | Design system web: lista de salas, chat, compositor, nova sala e membros + stories (75 a 81) | stories com a11y | visual |
| 9 | Desktop: seção `salas` na barra, `/salas/:id`, "conversar" nos amigos | verificação à mão + `quality` | UI |
| 10 | Design system nativo: os mesmos componentes + stories (75 a 82) | stories | visual |
| 11 | Mobile: aba Salas, chat na pilha raiz, "conversar" (um aparelho por vez) | verificação à mão + `quality` | UI |
| 12 | Docs: `api.md`, `security-e2ee.md`, e2ee skill, `design-system.md`, pisos de cobertura, ADR 011, roadmap, mapa de testes | — | docs |

## Decisões em aberto

| # | Decisão | Recomendação |
| - | ------- | ------------ |
| S1 | Sair do grupo e transferir o admin | **excluir o grupo** (só o admin) já existe (`DELETE /api/rooms/:id`, 32a–32g). Sair e transferir seguem fora: quem sai não pode girar a chave com segurança (já a conhece). Entra com um "pedido de rotação" que o admin atende |
| S2 | Editar, apagar e reagir a mensagens; confirmação de leitura por pessoa | fora desta fase (o modelo cifrado tem de definir o que "apagar" significa para quem já recebeu) |
| S3 | Verificação de identidade das chaves (número de segurança) | antes da v0.1 final; sem isso o servidor poderia entregar uma chave pública trocada |
| S4 | Persistir histórico decifrado no aparelho (busca, abrir offline) | não: só em memória (regra do `security-e2ee.md`) |
| S5 | Fila de envio offline | não: sem conexão, a mensagem vira `falhou` com tentar de novo |

## Fora de escopo

Anexos e `attachment_*` (Fase 3); chamadas (Fase 4); sair do grupo e trocar de admin (S1); editar,
apagar e reações (S2); número de segurança (S3); busca no texto; menções; push com o app fechado;
confirmações de leitura por pessoa; DMs com bloqueio que apaguem o histórico.

## Critérios de aceite

- [x] Todas as linhas 1 a 74 têm teste; 75 a 82 verificadas nas stories e à mão.
- [x] Cobertura não caiu abaixo do piso de nenhum pacote (e os pisos sobem se a cobertura subir).
- [x] Teste prova que o banco só tem ciphertext (linha 42) e que quem foi removido não lê mensagens novas (linhas 22 e 32).
- [x] `api.md`, `security-e2ee.md`, `e2ee-protocol`, `design-system.md` atualizados; ADR 011.
- [x] Roadmap: Fase 2 marcada no PR que entrega cada item.
- [ ] Verificado à mão, um aparelho por vez: duas pessoas conversam entre desktop e celular; criar
      grupo, adicionar e remover alguém e ver que a pessoa removida não lê o que vem depois.
