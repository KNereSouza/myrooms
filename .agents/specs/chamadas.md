# Spec: Chamadas de voz, vídeo e tela com E2EE (Fase 4 do roadmap)

> Status: **aprovada** (A1 a A7 aprovadas; D2 fechada; o requisito de eco, A8 e os itens 62 a 67, veio de um pedido na aprovação, com o comportamento de segurança a confirmar). Regra:
> `.agents/rules/testing-workflow.md` (TDD estrito, honeycomb). Roadmap: `v0.1-roadmap.md`, Fase 4.
> Segurança: `security-e2ee.md` e a skill `e2ee-protocol` (seção "Mídia"). Base: `v0.1-core.md`
> (LiveKit SFU), `salas-chat.md` (salas e RoomKey por versão) e `anexos.md` (padrão de limpeza e de testes).

## Objetivo

Quem está numa sala (DM ou grupo) entra numa chamada com voz, vídeo e compartilhamento de tela, no
desktop e no celular. A mídia sai do aparelho **já cifrada** (E2EE por *insertable streams*): o
LiveKit só repassa pacotes que não consegue abrir. O servidor da aplicação só decide quem pode
entrar (token curto) e sabe quem está na chamada (webhook assinado); nunca vê mídia nem chave.

## Decisões já tomadas

| # | Decisão | Valor |
| - | ------- | ----- |
| C1 | Mídia | **LiveKit SFU próprio** (já no `docker-compose`, backend Valkey, `auto_create: false`). A sala do LiveKit se chama como a sala do chat (`roomId`, UUID) |
| C2 | Quem entra | só **membros** da sala (e DM só entre amigos); uma chamada por sala, até 50 pessoas (limite do grupo) |
| C3 | Chave da chamada | **derivada da RoomKey da versão atual** por HKDF-SHA256, `info = myrooms:call:v1:<roomId>:<keyVersion>`, 32 bytes. Todos os aparelhos chegam à mesma chave sem trocar nada novo; quem não tem a versão não deriva |
| C4 | Cifra | `ExternalE2EEKeyProvider` (chave compartilhada) com o worker E2EE no desktop e o `RNE2EEManager` no celular. **E2EE ligado antes de conectar**; sem E2EE não há chamada |
| C5 | Token | JWT do LiveKit emitido pelo servidor, **curto** (padrão 120 s), `identity = userId`, só `roomJoin` da sala, `canPublish`/`canSubscribe`, **sem** `canPublishData` |
| C6 | Quem está na chamada | o **webhook** do LiveKit (assinatura verificada sobre o corpo cru) é a fonte da verdade; o estado fica no Valkey e os membros recebem `call.updated` por WebSocket |
| C7 | Qualidade | presets do `@myrooms/media-core`: câmera 1080p30, tela **1080p60 a 6 Mbps**, voz Opus mono, áudio do sistema Opus estéreo 128 kbps |
| C8 | iOS (**D2 fechada**) | voz e vídeo completos; **sem compartilhamento de tela** (vai para a v0.2). Android e desktop têm tudo |
| C9 | Sem extras | sem gravação, sem canal de dados, sem chat dentro da chamada (o chat é o da sala) |
| C11 | Sem eco ao compartilhar áudio | **o áudio das pessoas da chamada nunca volta para a chamada**: ao compartilhar o áudio do sistema, a captura exclui o áudio do próprio app (as vozes da sala) e leva só o resto (música, vídeo, jogo). Estratégia por plataforma nos itens 62 a 67 e 73 |
| C10 | Visível ao LiveKit e ao servidor | `userId`, nome de exibição, sala, horários, quais tracks existem (mic, câmera, tela) e bitrate. **Não** o conteúdo de áudio nem de vídeo |

## Modelo de cifragem

```
RoomKey (versão v)  ──HKDF-SHA256(info = "myrooms:call:v1:<roomId>:<v>")──▶  callKey (32 bytes)
callKey  ──ExternalE2EEKeyProvider.setKey──▶  cifra cada frame de áudio e vídeo no aparelho
SFU (LiveKit)       repassa frames cifrados; token só diz quem pode entrar
```

- A `callKey` vive **só em memória** e é descartada ao sair da chamada ou ao trancar o cofre.
- O `ExternalE2EEKeyProvider` não faz rotação no meio da sala. Por isso (A1) **mudar a versão da
  RoomKey (entrada ou saída de membro) encerra a chamada** e todos entram de novo com a chave nova.
  Isso também derruba quem saiu do grupo: ele tem a chave antiga, então o servidor o remove da sala
  do LiveKit (e a chave nova ele não deriva).
- A RoomKey já é exportável no aparelho (`openRoomKey` a importa assim, para poder selá-la a novos
  membros na rotação). `deriveCallKey` exporta os bytes só dentro da função, deriva com HKDF e **zera**
  os buffers; nada muda no `chat-store`.

## Comportamento (a spec)

### Token (`POST /api/calls/token`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 1 | Membro de um grupo, `keyVersion` = a atual | pede o token | `200 { url, token, expiresAt }`; o JWT decodificado tem `identity = userId`, `name`, `room = roomId`, `roomJoin`, `canPublish`, `canSubscribe`, `canPublishData = false` e validade `CALL_TOKEN_TTL_SECONDS` |
| 2 | Membro de uma DM com amizade | pede o token | `200`, igual |
| 3 | A sala do LiveKit ainda não existe | pede o token (ou duas pessoas ao mesmo tempo) | a sala é criada **uma vez**, sem erro na segunda chamada |
| 4 | Sem sessão | pede | `401` |
| 5 | Não é membro, sala inexistente ou id inválido | pede | `404 NOT_FOUND`, **igual** nos três casos |
| 6 | DM e a amizade acabou | pede | `403 NOT_FRIENDS` |
| 7 | `keyVersion` diferente da atual | pede | `409 STALE_KEY_VERSION { currentKeyVersion }` |
| 8 | Corpo inválido | pede | `400 VALIDATION_ERROR` |
| 9 | Mais de 20 pedidos por minuto | pede | `429 RATE_LIMITED` |
| 10 | Token de uma sala | tenta entrar em outra | o LiveKit recusa (o teste confere o `room` do JWT e usa o LiveKit real) |
| 11 | LiveKit fora do ar | pede | `503 CALLS_UNAVAILABLE`, sem detalhes internos |

### Estado da chamada (`POST /api/calls/webhook`, `GET /api/calls/active`, WebSocket)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 12 | Assinatura válida | `participant_joined` de uma sala do app | entra no conjunto `call:<roomId>` (Valkey) e os membros recebem `call.updated { roomId, participants }` |
| 13 | Idem | `participant_left` | sai do conjunto; `call.updated` com a lista nova |
| 14 | Última pessoa saiu, ou `room_finished` | evento | conjunto apagado; `call.updated` com `participants: []` |
| 15 | Assinatura válida | `room_started` ou evento desconhecido | `200`, sem efeito |
| 16 | `Authorization` ausente, inválido ou com outra chave | chega | `401`, nada muda |
| 17 | Corpo alterado (o `sha256` do JWT não bate) | chega | `401`, nada muda |
| 18 | Nome de sala que não é de uma sala do app | chega | `200`, ignorado, sem evento |
| 19 | O mesmo `id` de evento (nova tentativa do LiveKit) | chega de novo | `200`, **sem** evento duplicado (ids vistos no Valkey, 10 min) |
| 20 | A mesma pessoa entra em um segundo aparelho | chega `joined` | o LiveKit derruba o primeiro (identidade única); a lista conta a pessoa **uma vez** |
| 21 | Corpo com mais de 64 KB | chega | `413` |
| 22 | Sessão ativa | `GET /api/calls/active` | `200 { calls: [{ roomId, participants }] }` só das salas em que sou membro e que têm gente; `401` sem sessão |
| 23 | Pessoa que não é da sala | está conectada ao WebSocket | **não** recebe `call.updated` dessa sala |

### Ligação com as salas (rotação, remoção e exclusão)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 24 | Chamada ativa | `PUT /api/rooms/:id/members` (rotação da chave) | o servidor encerra a sala do LiveKit (derruba todos) e envia `call.ended { roomId, reason: 'key_rotated' }`; o `PUT` termina em `204` |
| 25 | Pessoa removida do grupo | pede token depois | `404 NOT_FOUND` (e a derrubada do item 24 já a tirou da chamada) |
| 26 | Chamada ativa | `DELETE /api/rooms/:id` | sala do LiveKit encerrada, `call.ended { reason: 'room_deleted' }` |
| 27 | O LiveKit falha ao encerrar | rotação ou exclusão | 3 tentativas (200 ms); se ainda falhar, **erro no log** e a operação da sala termina mesmo assim (como `purgeFiles`) |
| 28 | Sem chamada ativa | rotação ou exclusão | o LiveKit **não** é chamado |

### crypto-core (`deriveCallKey`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 29 | A mesma RoomKey, sala e versão | deriva duas vezes (dois aparelhos) | os **mesmos** 32 bytes |
| 30 | `roomId` ou `keyVersion` diferentes | deriva | chave **diferente** |
| 31 | Qualquer derivação | compara com os bytes da RoomKey | **nunca** é igual nem contém a RoomKey |
| 32 | RoomKey de outra versão | deriva | chave diferente (quem não tem a versão nova não chega na chave nova) |
| 33 | Qualquer derivação | termina | os bytes brutos da RoomKey exportados para a derivação são **zerados**; a RoomKey continua utilizável (cifra e decifra mensagens como antes) |

### Lógica de cliente (`client-core`, `createCallStore`, com transporte falso)

O transporte é uma porta (`CallTransport`): `connect`, microfone, câmera, tela, `disconnect` e eventos.
O LiveKit de verdade fica nos adaptadores do desktop e do celular; a regra toda se testa sem WebRTC.

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 34 | Sala aberta, cofre aberto | `join(roomId)` | pede o token com a `keyVersion` atual, deriva a chave, **liga o E2EE** e só então conecta; estado `connecting` → `connected`; microfone ligado, câmera desligada |
| 35 | O adaptador não consegue ligar o E2EE | `join` | **não conecta**: `não deu para proteger a chamada.` (nunca chamada sem cifra) |
| 36 | `409 STALE_KEY_VERSION` | `join` | recarrega a sala e tenta **uma** vez; se repetir, erro em texto |
| 37 | Já em uma chamada, de outra sala | `join` | `você já está em uma chamada.`, sem pedir token |
| 38 | Em chamada | `lock()` (cofre trancado ou sair da conta) | desconecta, para as mídias e descarta a chave |
| 39 | Em chamada | chega `call.ended` (`key_rotated`) | desconecta e mostra `a chave da sala mudou. entre de novo.` com `[entrar de novo]`; `room_deleted`: `o grupo foi excluído.` |
| 40 | Em chamada | chega a lista do transporte | participantes (eu primeiro, nome pelos membros da sala), com microfone, câmera, tela e `falando` **como texto** |
| 41 | Em chamada | alterna o microfone | estado `microfone desligado/ligado` em texto; permissão negada: mensagem com o caminho para liberar |
| 42 | Em chamada | liga ou desliga a câmera | idem; permissão negada: mensagem |
| 43 | A plataforma permite tela | inicia e para o compartilhamento | estados em texto; **cancelar** o seletor não é erro; parar pelo botão do sistema volta o estado a desligado |
| 44 | Conexão cai | o transporte avisa | `reconectando...`; volta: `connected`; passou de 30 s: falha com `[entrar de novo]` |
| 45 | A mesma pessoa entra em outro aparelho | este é derrubado | `você entrou em outro aparelho.` |
| 46 | Participante remoto cuja mídia não decifra | o transporte avisa | marcado `sem chave` (texto), sem imagem nem som; a chamada continua |
| 47 | Em chamada | `leave()` | desconecta, **para** microfone, câmera e tela e descarta a chave |
| 48 | App aberto | `GET /api/calls/active` e `call.updated` | o store guarda quem está em cada sala; a sala aberta mostra `em chamada · Bia, Caio` e `[entrar]`; sem participantes, some |
| 49 | Erros ao pedir o token | `401`, `403`, `404`, `429`, `503` | uma mensagem na voz da marca para cada |
| 50 | Câmera, tela, voz e áudio do sistema | o adaptador monta as opções | vêm dos presets do `media-core` (1080p30, 1080p60 a 6 Mbps, mono, estéreo 128 kbps) |
| 51 | Qualquer momento | — | a chave, o token e os nomes da chamada **não** vão para disco |

### Interface (verificação por story e à mão)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 52 | Em chamada | olhar a barra | estado em texto e `[microfone]`, `[câmera]`, `[tela]`, `[sair]`; cada estado é **texto**, nunca só cor |
| 53 | Com 1, 2, 3 a 4 e 5 ou mais pessoas | olhar a grade | cada quadro tem nome, estados em texto e `falando`; a tela compartilhada fica em destaque |
| 54 | Na conversa | há chamada ativa | banner `em chamada · nomes` com `[entrar]` |
| 55 | Desktop, compartilhar | abrir o seletor | lista de telas e janelas com miniatura e **nome em texto**; `[cancelar]` |
| 56 | Leitor de tela e teclado | usar a chamada | botões nomeados, mudanças de estado anunciadas (`aria-live`), foco visível |
| 57 | Celular | usar a chamada | alvos de toque de 44 pt; `[tela]` **não aparece** no iOS |

### Desktop (Electron)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 58 | Câmera ou microfone negados pelo macOS | entrar com mídia | mensagem com o caminho em Ajustes do Sistema |
| 59 | O worker E2EE (`livekit-client/e2ee-worker`) | abrir a chamada | empacotado pelo Vite; a CSP permite `worker-src 'self' blob:` e conectar ao `LIVEKIT_URL`; sem E2EE não há chamada |
| 60 | Compartilhar tela | o renderer pede as fontes | o `main` devolve `id`, `nome`, tipo e miniatura pequena (`desktopCapturer`); a escolha volta ao `main` |
| 61 | Há uma escolha recente | `getDisplayMedia` | `setDisplayMediaRequestHandler` concede **só** essa fonte e **uma vez**; sem escolha, **nega** |
| 62 | Windows ou macOS 14.2 ou mais | compartilhar com áudio do sistema | o `getDisplayMedia` pede `audio: { restrictOwnAudio: true, suppressLocalAudioPlayback: true }`; o `main` concede `audio: 'loopback'` e o Electron (com o conserto do PR #52455) escolhe o dispositivo **sem o áudio do próprio app**, então a voz das pessoas da sala **não entra** na captura |
> **Verificado na fase 9 (Electron 45.5.0):** a documentação da API (`Streams.audio`) diz que o `loopback` só é suportado no **Windows**. Por falhar fechado (A8), o `main` só concede `audio: 'loopback'` no Windows (`display-media.ts`); no macOS e no Linux o compartilhamento é só vídeo, com o aviso `sem áudio do sistema` (itens 64 e 65). Subir o Electron e liberar o macOS 14.2+ exige repetir o roteiro do item 66 antes.
| 63 | A faixa de áudio capturada | o adaptador confere `track.getSettings().restrictOwnAudio === true` | só então publica o áudio do sistema; se a confirmação não vier, **não publica o áudio** e mostra `sem áudio do sistema: não deu para separar a voz da chamada. use fones.` (o vídeo segue) |
| 64 | macOS 14.2 ou mais | compartilhar com áudio | exige `NSAudioCaptureUsageDescription` no Info.plist e a permissão de áudio do sistema; sem ela a faixa nasce sem amostras, então o app **detecta** (nenhuma amostra em 2 s) e diz `sem áudio do sistema` |
| 65 | Linux, macOS antigo, ou permissão negada | compartilhar | só vídeo, com o aviso `sem áudio do sistema` |
| 66 | Dois aparelhos na sala, um compartilhando com áudio do sistema e caixas ligadas | os outros falam e a música toca | quem fala **não se ouve de volta**, e quem compartilha **não escuta eco** de ninguém; os outros ouvem só a música/vídeo e a voz de quem fala (roteiro à mão, com caixas e sem fones; **critério de aceite**) |
| 67 | Microfone aberto durante a chamada | alguém fala nas caixas | o cancelamento de eco do microfone (`echoCancellation`) fica **ligado** nos presets de voz; o teste confere as opções de captura |
| 68 | macOS sem a permissão de Gravação de Tela | compartilhar | mensagem clara |
| 69 | Em chamada | fechar a janela ou sair do app | desconecta e para as mídias |

### Celular (Expo)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 70 | Primeiro uso do microfone ou da câmera | entrar | a permissão é pedida **na hora** (não no início do app); negada: mensagem com atalho para os ajustes |
| 71 | `registerGlobals()` e o `RNE2EEManager` com chave externa | iniciar a chamada | o E2EE liga antes de conectar (mesma regra do item 35) |
| 72 | Android em chamada | app em segundo plano | **foreground service** (microfone e câmera) com notificação `em chamada` e `[sair]`; a chamada segue; ao sair, o serviço para |
| 73 | Android | compartilhar tela | MediaProjection com foreground service do tipo `mediaProjection`; 1080p60 se o aparelho aguentar, senão o melhor possível; áudio do sistema só se o SDK suportar (R4) e **só mídia e jogos** (a voz da chamada usa o uso `VOICE_COMMUNICATION` do Android e fica de fora da captura); se não der para garantir a separação, **sem áudio** e o aviso do item 63 |
| 74 | iOS | em chamada, app vai ao segundo plano | o áudio continua (`audio` e `voip` do `app.json`); o vídeo local pausa |
| 75 | iOS | — | `[tela]` não existe (C8) |
| 76 | Celular, app em segundo plano | o WebSocket do app fecha | a chamada **não** depende dele (é o LiveKit) |

## Riscos e pontos a verificar na fase

| # | Risco | Como tratar |
| - | ----- | ----------- |
| R1 | **Eco:** o áudio do sistema incluiria a voz dos outros, que voltaria para eles | **C11 e itens 62 a 67.** Confirmar que o Electron 45 instalado traz o conserto do PR #52455 (backports 43 e 44 mesclados, rótulo 45) e que o `restrictOwnAudio` vale em Windows e macOS; senão, atualizar o Electron. Sem confirmação em tempo de execução, sem áudio do sistema (item 63) |
| R2 | **UDP no emulador Android** (portas 50000 a 50100) e URL do LiveKit visível pelo celular | `LIVEKIT_PUBLIC_URL` com o IP da rede; testar no emulador e em aparelho real; documentar |
| R3 | **Permissões do macOS** (câmera, microfone, gravação de tela, áudio do sistema) variam entre app empacotado e `pnpm dev` | testar nos dois; a mensagem de erro precisa ser distinta de "falha de rede" |
| R4 | **RN:** E2EE com chave externa e áudio do sistema no Android | provar com 2 aparelhos antes de fechar a fase; se o SDK não suportar o áudio do sistema, é só vídeo e o app diz |
| R5 | **Derrubada que falha** deixaria quem saiu ouvindo | as 3 tentativas do item 27 e o erro no log; reavaliar com a D3 (VPS) |
| R6 | **Memória e CPU** de 1080p60 com E2EE no celular | medir no aparelho real, um de cada vez |

## Decisões a aprovar

| # | Decisão | Recomendação |
| - | ------- | ------------ |
| A1 | Trocar a chave **no meio** da chamada | **encerrar e entrar de novo** (simples e seguro). Chave suave com anel de chaves exige provedor próprio: v0.2 |
| A2 | "Chamar" | sem toque nem push: quem está com o app aberto vê o banner na conversa e na lista. Notificação e toque ficam para depois |
| A3 | Vários aparelhos | **um por pessoa** por chamada (o novo derruba o antigo), e **uma chamada por aparelho** |
| A4 | Onde há chamada | só dentro de uma sala (DM ou grupo), até 50 pessoas; sem chamada avulsa |
| A5 | LiveKit nos testes de integração | contêiner **real** (`livekit/livekit-server`, testcontainers) para token, sala e derrubada; o webhook é testado com requisições assinadas pelo próprio teste, e **um** teste de fumaça com o LiveKit chamando o host |
| A6 | Várias telas ao mesmo tempo | **permitir** (o LiveKit suporta); a mais recente fica em destaque |
| A7 | Nome no token | **sim**: o servidor já conhece o nome; o E2EE cobre a mídia, não metadados (C10) |
| A8 | Compartilhar áudio quando a separação não é confirmada | **falhar fechado**: só vídeo, com o aviso `use fones` (item 63). Quem usa fones poderia ligar o áudio mesmo assim; fica para depois, se fizer falta |

## Contrato

- **Rotas** (vão para `api.md` no mesmo PR): `POST /api/calls/token`, `POST /api/calls/webhook` (corpo cru
  `application/webhook+json`, sem sessão, autenticada pelo JWT do LiveKit), `GET /api/calls/active`.
- **Eventos WebSocket** (servidor → membros): `call.updated { roomId, participants: string[] }` e
  `call.ended { roomId, reason: 'key_rotated' | 'room_deleted' }`.
- **Schemas Zod** (`shared-types`): entrada e saída do token, lista de chamadas ativas, os dois eventos,
  `CALL_TOKEN_TTL` e o limite do corpo do webhook.
- **Ambiente:** `CALL_TOKEN_TTL_SECONDS` (padrão 120, de 30 a 600) e `LIVEKIT_PUBLIC_URL` (opcional; o
  padrão é o `LIVEKIT_URL`); já existem `LIVEKIT_URL`, `LIVEKIT_API_KEY` e `LIVEKIT_API_SECRET`. O
  `infra/livekit.yaml` continua apontando o webhook para `/api/calls/webhook`.
- **Banco:** nenhuma migration. O estado da chamada fica no Valkey: `call:<roomId>` (conjunto de
  `userId`, TTL renovado a cada evento) e `callevt:<id>` (eventos já vistos, 10 min).
- **Impacto em E2EE:** sim. ADR 013, `security-e2ee.md` (seção de mídia) e a skill `e2ee-protocol`
  (`deriveCallKey`, HKDF `info`, E2EE antes de conectar).

## Plano faseado (TDD)

Cada fase é um ciclo **vermelho → verde → refatora**, termina com `pnpm quality` verde e vira um PR
empilhado (merge de cima para baixo). Celular: **um aparelho por vez**.

| Fase | Entrega | Testes (escritos primeiro) | Camada |
| ---- | ------- | -------------------------- | ------ |
| 1 | `shared-types`: schemas do token, da lista ativa e dos eventos; env novas | specs dos schemas e do env | unitário |
| 2 | `crypto-core`: `deriveCallKey` (29 a 33) | `call-key.spec.ts` | unitário |
| 3 | Server `calls`: serviço LiveKit (criar sala, derrubar) e `POST /api/calls/token` (1 a 11) | `calls-token.int.spec.ts` (LiveKit real, A5) | integração |
| 4 | Server: webhook assinado, estado no Valkey, `call.updated` e `GET /api/calls/active` (12 a 23) | `calls-webhook.int.spec.ts` + um de fumaça | integração |
| 5 | Server: encerrar a chamada na rotação e na exclusão da sala (24 a 28) | `calls-rooms.int.spec.ts` | integração |
| 6 | `client-core`: `createCallStore`, API de chamadas e porta `CallTransport` (34 a 51) | specs com transporte falso | unitário |
| 7 | Design system web: barra, grade, banner e seletor de fonte + stories (52 a 56) | stories com a11y | visual |
| 8 | Desktop: adaptador LiveKit, voz e vídeo, E2EE com worker, permissões e CSP (58, 59, 69) | specs do adaptador + à mão | unitário + UI |
| 9 | Desktop: compartilhar tela, seletor de fonte e áudio do sistema sem eco (60 a 68) | specs do `main` + à mão | unitário + UI |
| 10 | Design system nativo: os mesmos componentes + stories (57) | stories | visual |
| 11 | Mobile: voz e vídeo, permissões, E2EE, iOS (70, 71, 74, 75, 76) | à mão, um aparelho por vez | UI |
| 12 | Mobile Android: foreground service e compartilhar tela (72, 73) | à mão | UI |
| 13 | Docs: `api.md`, `security-e2ee.md`, skill, `design-system.md`, ADR 013, roadmap, pisos (feita) | — | docs |

## Redesenho da tela de chamada (itens 77 a 92)

Pedido após o primeiro teste real: a tela tinha botões demais com texto, o vídeo esticava na vertical
e a chamada dividia a janela com a conversa. Decisões (ADR [014](../ADR/014-icones-da-chamada.md)):

| # | Comportamento | Onde |
|---|---|---|
| 77 | **Um quadrado 1:1 por pessoa** (`object-cover` no vídeo). `fitSquares(count, width, height, gap)` devolve o lado e as colunas que cabem na área; nunca passa de `height`/`width`, é ≥ 0 e maximiza o lado | `client-core` (spec) |
| 78 | Os quadrados ficam centralizados na área, sem esticar; 2 pessoas lado a lado em janela larga, uma sobre a outra em janela alta | `ParticipantGrid` (web e nativo) |
| 79 | O quadro mostra **só o nome** (e `você`); o estado completo vai no nome acessível (`statusText`). Aparece em texto: `mudo` (microfone desligado) e `sem chave`; quem fala ganha borda `fg` | `ParticipantGrid` |
| 80 | Tela compartilhada: palco (`object-contain`, sem cortar) com os quadrados numa faixa fixa de 112 px (nativo) / 128 px (web) | `ParticipantGrid` |
| 81 | **Controles só com ícones** (microfone, câmera, tela, sair), quadrados com borda; o ícone mostra o estado (riscado = desligado); `aria-label` com o verbo (`desligar o microfone`), `aria-pressed` e `title` no web. Sair: ícone e borda `danger` | `CallBar` |
| 82 | O estado da conexão (`> em chamada`, `> reconectando...`, o fim) e os avisos ficam numa linha de texto separada, no topo da tela; `aria-live` | `CallBar`, `CallScreen` |
| 83 | Desktop: a chamada é uma **rota própria** (`#/chamada/:roomId`) fora da casca do app (sem barra lateral). A conversa abre num painel lateral (ícone de balão) | desktop |
| 84 | Entrar na chamada navega para a rota própria; sair (ou a chamada acabar e fechar) volta para `#/salas/:roomId`. Abrir a rota sem estar na chamada dessa sala redireciona para a conversa | desktop (spec do roteamento) |
| 85 | Voltar à conversa **sem sair** da chamada (seta de voltar ao app): na conversa, em vez de `[chamar]`, aparece `> em chamada` com `[abrir a chamada]`, e a chamada segue ligada | `CallPanel` |
| 86 | Celular: a tela de chamada ocupa tudo; controles em ícones embaixo (alvo ≥ 44 pt); o balão abre a conversa | mobile |
| 87 | Tela cheia (celular deitado): **sem botões por padrão**; um toque na tela mostra `sair da tela cheia` e os controles; somem sozinhos após 3 s sem toque, e cada toque reinicia a contagem | `createAutoHide` (spec) |
| 88 | Em tela cheia, voltar do sistema (Android) sai da tela cheia, não da chamada | mobile |
| 89 | Reduzir movimento: a barra aparece e some sem animação | mobile |
| 90 | A faixa e o painel respeitam as áreas seguras (notch, barra de gestos) | mobile |
| 91 | O desktop tem uma saída da rota própria que **não** encerra a chamada (`voltar ao app`, ícone de seta), além do ícone de sair; vale o mesmo para o celular pelo balão da conversa | desktop e mobile |
| 92 | Ícones: um conjunto único de caminhos 24x24 em `@myrooms/design-tokens`, desenhados em SVG nos dois lados | `design-tokens` (spec) |

## Fora de escopo

Notificação e toque de chamada (push, CallKit, ConnectionService); gravação; chat ou reações dentro da
chamada; canal de dados; compartilhamento de tela no iOS (v0.2); rotação suave de chave no meio da
chamada (A1); chamada avulsa fora de sala; fundo virtual e cancelamento de ruído avançado; cota ou
estatísticas de uso; moderação (silenciar ou remover alguém da chamada); transmissão com mais de 50
pessoas; hospedagem do LiveKit em produção e TURN (Fase 5, D3).

## Critérios de aceite

- [ ] Todas as linhas da tabela de comportamento têm teste (ou story/verificação à mão, nas de interface e de plataforma).
- [x] Chamada com vídeo e tela compartilhada entre desktop e Android, com E2EE ativo (roteiro à mão, um aparelho por vez; feito pelo usuário em 2026-12-13).
- [ ] **Sem eco ao compartilhar o áudio do sistema:** com caixas e sem fones, ninguém ouve a própria voz de volta e a música chega aos outros (item 66; desktop e, onde houver áudio, Android).
- [ ] Com uma chave errada, o outro lado **não** ouve nem vê, e a interface diz `sem chave` (E2EE de verdade, não só ligado).
- [ ] Rotação da chave ou remoção do grupo tira a pessoa da chamada em curso (itens 24 a 26).
- [ ] Quem não é membro, ou foi removido, não consegue token (itens 5 e 25).
- [ ] Nada da chamada (chave, token, nomes) em disco, em log ou no servidor (item 51).
- [ ] Cobertura por pacote não caiu abaixo do piso (e só sobe).
- [ ] `api.md`, `security-e2ee.md`, a skill e a ADR 013 atualizados; `pnpm quality` verde.

> **Verificado na fase 12 (celular):**
> - **Tela no Android (73):** o `@livekit/react-native-webrtc` já sobe o serviço `mediaProjection` sozinho e o pedido do sistema serve de seletor. O WebRTC nativo **não captura o áudio do sistema** (nenhum `AudioPlaybackCapture` no SDK instalado), então a tela vai **só com vídeo** (1080p60) e o aviso `sem áudio do sistema` (item 65). Fecha o R4 na direção conservadora.
> - **Serviço da chamada (72):** não existe pronto; é o módulo local `apps/mobile/modules/call-service` (Kotlin). Fica de pé só com chamada **e** microfone ou câmera ligados, com o tipo de serviço igual ao que tem permissão concedida (o Android 14 derruba o app se o tipo não tiver permissão).
> - **Não compilado nem rodado:** não há JDK nesta máquina; o Kotlin não foi compilado.
