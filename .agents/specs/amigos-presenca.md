# Spec: Amigos e presença (Fase 1 do roadmap)

> Status: **implementada** (falta só a verificação à mão, último critério de aceite). Regra: `.agents/rules/testing-workflow.md` (TDD
> estrito, honeycomb). Roadmap: `v0.1-roadmap.md`, Fase 1.

## Objetivo

Dois usuários convidados se adicionam como amigos e passam a ver, em tempo real, quem está online,
ausente ou offline. Amizade é pré-requisito das DMs (Fase 2): só amigos conversam.

## Regras de domínio

- Uma amizade é **uma linha** em `friendships` por par de usuários, em qualquer direção. Hoje o
  índice único é direcional `(requester_id, addressee_id)`: a Fase 2 deste plano adiciona um índice
  único do par **sem direção**, para que dois pedidos cruzados e simultâneos não criem duas linhas.
- `pending`: `requester_id` pediu, `addressee_id` ainda não respondeu.
- `accepted`: os dois são amigos.
- `blocked`: **`requester_id` é quem bloqueou** (ao bloquear, a linha é reescrita com o bloqueador
  em `requester_id`). O bloqueado não é avisado e não vê a linha em nenhuma lista.
- Recusar e desfazer **apagam a linha** (não existe status `rejected`): quem foi recusado não é
  avisado, e o pedido segue como "enviado" para ele (evita revelar a recusa). Pode pedir de novo.
- Pedir amizade a quem **não existe** ou **bloqueou você** responde igual (`404 USER_NOT_FOUND`):
  a rota não revela quem tem conta nem quem bloqueou. Só convidados autenticados chamam a rota, e ela
  tem limite de taxa.
- Presença: `online` (conectado), `away` (conectado, marcado ausente pelo cliente) e `offline`
  (sem conexão). Só **amigos aceitos** recebem a presença de alguém. A presença é do usuário, não de
  cada aparelho: ele fica `online` enquanto tiver pelo menos uma conexão WS.

## Comportamento (a spec)

### Pedidos (`POST /api/friends/requests`, corpo `{ addresseeEmail }`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 1 | Ana e Bia têm conta | Ana pede amizade ao e-mail da Bia | `201 Friendship` com `status: pending`, `requesterId` = Ana |
| 2 | idem | o e-mail vem com maiúsculas | casa mesmo assim (e-mail é comparado em minúsculas) |
| 3 | Bia está conectada no WS | Ana pede amizade | Bia recebe `friendship.update` com o pedido |
| 4 | — | Ana pede o próprio e-mail | `400 CANNOT_ADD_SELF` |
| 5 | e-mail sem conta | Ana pede | `404 USER_NOT_FOUND` |
| 6 | Bia bloqueou Ana | Ana pede amizade à Bia | `404 USER_NOT_FOUND`, nada é gravado |
| 7 | Ana bloqueou Bia | Ana pede amizade à Bia | `409 USER_BLOCKED` |
| 8 | Ana já pediu à Bia e ela não respondeu | Ana pede de novo | `409 ALREADY_REQUESTED` |
| 9 | já são amigos | qualquer um pede de novo | `409 ALREADY_FRIENDS` |
| 10 | Bia já pediu amizade à Ana | Ana pede à Bia | os pedidos se cruzam: vira amizade (`200`, `accepted`) e os dois recebem `friendship.update` |
| 11 | dois pedidos cruzados chegam ao mesmo tempo | ambos gravam | só uma linha existe no par (o índice único do par garante); o perdedor da corrida vira o caso 10 |
| 12 | sem sessão | qualquer rota de `/api/friends` | `401` |
| 13 | corpo inválido (e-mail mal formado) | pedir | `400` com `details` do Zod |
| 14 | Ana fez 10 pedidos no último minuto | faz o 11º | `429` |

### Responder, cancelar e desfazer (`PATCH /api/friends/:id`, `DELETE /api/friends/:id`)

`PATCH` recebe `{ action: 'accept' | 'reject' | 'block' }`.

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 15 | pedido de Ana para Bia | Bia aceita | `200 Friendship` `accepted`; Ana (se conectada) recebe `friendship.update` |
| 16 | idem | Ana tenta aceitar o próprio pedido | `403 FORBIDDEN`, a linha não muda |
| 17 | amizade já aceita | alguém aceita de novo | `409 NOT_PENDING` |
| 18 | pedido de Ana para Bia | Bia recusa | `204`, linha apagada, Ana **não** recebe evento |
| 19 | pedido pendente ou amizade aceita | qualquer parte bloqueia | `200 Friendship` `blocked` com o bloqueador em `requesterId`; o outro lado recebe `friendship.removed` (some das listas, sem saber do bloqueio) |
| 20 | Ana bloqueou Bia | Bia tenta aceitar, recusar ou bloquear essa linha | `404 NOT_FOUND` (para ela a linha não existe) |
| 21 | amizade aceita | qualquer parte faz `DELETE` | `204`; o outro lado recebe `friendship.removed` |
| 22 | pedido pendente enviado por Ana | Ana faz `DELETE` (cancelar) | `204`; Bia recebe `friendship.removed` |
| 23 | Ana bloqueou Bia | Ana faz `DELETE` (desbloquear) | `204`; ninguém é avisado |
| 24 | Ana bloqueou Bia | Bia faz `DELETE` | `404 NOT_FOUND`, a linha segue |
| 25 | `:id` de uma linha em que o usuário não é parte | qualquer `PATCH`/`DELETE` | `404 NOT_FOUND` (não revela que a linha existe) |
| 26 | `:id` que não é UUID, ou `action` desconhecida | `PATCH` | `400` |

### Listar (`GET /api/friends`)

Resposta: `{ friends, incoming, outgoing, blocked }`, cada item `{ id, user: PublicUser, createdAt }`
(`friends` traz também `presence`).

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 27 | Ana tem 1 amiga, 1 pedido recebido, 1 enviado e 1 bloqueada | Ana lista | cada linha cai na lista certa |
| 28 | Bia bloqueou Ana | Ana lista | a linha não aparece em nenhuma lista dela |
| 29 | amiga conectada | Ana lista | `friends[].presence` é `online` (ou `away`); sem conexão, `offline` |
| 30 | — | Ana lista | `PublicUser` traz só `id`, `name`, `image`, `publicKey`; **nunca** `email` nem cofre |

### Presença (WebSocket `/ws`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 31 | Ana e Bia são amigas, Ana está conectada | Bia conecta | Ana recebe `presence.update { userId: Bia, status: 'online' }` |
| 32 | idem | Bia conecta | Bia recebe um `presence.update` por amigo que já está online (retrato inicial) |
| 33 | Bia já tem uma conexão (desktop) | abre outra (celular) | nenhum `presence.update` novo (continua `online`) |
| 34 | Bia tem duas conexões | fecha uma | nenhum evento; fecha a última: Ana recebe `presence.update` `offline` |
| 35 | Bia conectada | envia `presence.set { status: 'away' }` | Valkey guarda `away` e Ana recebe `presence.update` `away`; `online` volta ao normal do mesmo jeito |
| 36 | Bia está `away` | envia `ping` | continua `away`, só renova o TTL (hoje o `ping` sobrescreve para `online`: bug a corrigir) |
| 37 | Bia conectada | envia `presence.set { status: 'offline' }` | `400`-equivalente: erro `INVALID_EVENT` e nada muda (aparecer offline fica fora do escopo) |
| 38 | Ana e Bia **não** são amigas (ou pendente, ou bloqueadas) | Bia conecta ou muda a presença | Ana não recebe nada |
| 39 | Ana e Bia ficam amigas com as duas conectadas | Bia aceita | cada uma recebe o `presence.update` da outra |
| 40 | Ana e Bia eram amigas, conectadas | desfazem ou bloqueiam | a partir daí, nenhuma recebe a presença da outra |
| 41 | Bia está `away` e fecha a última conexão | — | a chave `presence:<id>` é apagada (offline) |

## Contrato

- **Rotas** (`api.md` no mesmo PR): `POST /api/friends/requests`, `GET /api/friends`,
  `PATCH /api/friends/:id`, `DELETE /api/friends/:id`. Todas com sessão. Erros no formato
  `{ error: { code, message, details? } }`.
- **Eventos WS** (`api.md`): `friendship.update` (já existe no schema) e **novo** `friendship.removed
  { friendshipId }`. `presence.set` do cliente passa a aceitar só `online | away`. `presence.update`
  (já existe) é reaproveitado.
- **Schemas Zod** em `packages/shared-types`: `friendshipViewSchema`, `friendViewSchema`,
  `friendsListSchema`, `settablePresenceSchema`; `respondFriendRequestInputSchema` e `sendFriendRequestInputSchema` já
  existem.
- **Banco:** nova migration com índice único do par sem direção em `friendships`
  (`least(requester_id, addressee_id), greatest(...)`). Sem outras tabelas.
- **Valkey:** `presence:<userId>` guarda `online` ou `away` (TTL 60 s renovado pelo `ping`); o
  `offline` é a ausência da chave.
- **Limite de taxa:** `POST /api/friends/requests` com 10 por minuto por usuário.
- **Impacto em E2EE:** nenhum. Amizade e presença não carregam conteúdo cifrado. `publicKey` aparece
  no `PublicUser` (já é pública) e servirá para selar a RoomKey na Fase 2.
- **Limite conhecido:** o registro de conexões é em memória, então a v0.1 roda **uma instância** do
  server. Se o processo cair sem fechar os sockets, a chave expira em até 60 s no Valkey, mas os
  amigos não recebem o `offline` (só ao recarregar a lista). Aceito para a v0.1; escalar para várias
  instâncias exige publicar a presença pelo Valkey (pub/sub) e fica para depois.

## Plano faseado (TDD)

Cada fase é um ciclo **vermelho → verde → refatora** e termina com `pnpm quality` verde, commit e
checkbox do roadmap quando o item fecha. Sobem em PRs empilhados, como na Fase 0.

| Fase | Entrega | Testes (escritos primeiro) | Camada |
| ---- | ------- | -------------------------- | ------ |
| 1 | Schemas de `friends`/presença e evento `friendship.removed`; `presence.set` só `online\|away` | `friends.spec.ts` e `ws-events.spec.ts` (aceita/recusa payloads) | unitário |
| 2 | Migration do índice único do par | inserir `(a,b)` e depois `(b,a)` falha; `(a,c)` passa (linha 11) | integração |
| 3 | `POST /api/friends/requests` com store Drizzle, serviço e rota | linhas 1, 2, 4 a 10, 12 a 14 | integração |
| 4 | `PATCH`/`DELETE /api/friends/:id` | linhas 15 a 26 | integração |
| 5 | `GET /api/friends` (sem presença ainda: `offline`) | linhas 27, 28, 30 | integração |
| 6 | Eventos `friendship.update`/`removed` pelo registro de conexões | linhas 3, 10, 15, 19, 21, 22 (com WS real) | integração |
| 7 | Presença: transmitir a amigos, retrato inicial, `away`, `ping` sem sobrescrever, última conexão | linhas 29, 31 a 41; a lógica de "primeira/última conexão" tem unitário próprio | integração + unitário |
| 8 | Desktop: lista de amigos, pendentes, pedir por e-mail, indicador de presença | reducer/estado do cliente (unitário) + verificação à mão | unitário + manual |
| 9 | Mobile: as mesmas telas | idem | unitário + manual |
| 10 | Docs e fechamento: `api.md`, `testing-workflow.md` se mudar o piso, ADR/roadmap marcados, catraca de cobertura | — | — |

Mutação (prova de que o teste não é vazio): em cada fase de server, quebrar a regra de propósito e
ver o teste falhar antes de seguir (por exemplo, remover a checagem "só o destinatário aceita" e
confirmar que a linha 16 fica vermelha).

## Fora de escopo

- Aparecer offline (invisível) e status personalizado.
- Sugestão de amigos, busca por nome, importar contatos.
- Notificação push de pedido de amizade (vem com o push do mobile, depois da v0.1).
- Presença com várias instâncias do server.
- Convidar por link para quem ainda não tem conta (o cadastro segue só por convite do admin).

## Onde estão os testes

| Linhas | Arquivo |
| ------ | ------- |
| 1, 2, 4 a 14 | `apps/server/test/features/friends/friend-requests.int.spec.ts` |
| 11 (índice do par) | `friendships-schema.int.spec.ts` |
| 3, 10, 15, 18, 19, 21 a 23 (eventos e silêncios) | `friend-events.int.spec.ts` |
| 15 a 26 | `friend-responses.int.spec.ts` |
| 27, 28, 30 | `friends-list.int.spec.ts` |
| 29, 31 a 41 | `presence.int.spec.ts` (e `shared/ws/gateway-failures.spec.ts` para a falha do Valkey) |
| Clientes | `packages/shared-types` (`friends-state`, `friends-messages`), `packages/client-core` (`realtime`, `friends-api`, `friends-store`, `api-call`, `web-socket-adapter`) |

Mutação provada em cada fase de server (quebrar a regra e ver o teste falhar); o resumo está no PR de
cada passo e os achados na ADR 009.

## Critérios de aceite

- [x] Todas as linhas da tabela de comportamento têm teste (mapa acima).
- [x] Cobertura do server não caiu abaixo do piso (e o piso subiu: 96/96/93/91).
- [x] `api.md` atualizado (rotas, eventos, presença, limite de taxa).
- [x] Roadmap: itens da Fase 1 marcados no PR que os entrega.
- [ ] Verificado à mão: dois usuários (desktop e celular, um aparelho por vez) se adicionam e veem a
      presença mudar em tempo real. **Pendente:** ninguém rodou o app com dois usuários reais ainda.
