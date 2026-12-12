# Spec: Anexos cifrados (Fase 3 do roadmap)

> Status: **rascunho** (aguardando aprovação das decisões A2 a A5; A1 decidida (F6)). Regra:
> `.agents/rules/testing-workflow.md` (TDD estrito, honeycomb). Roadmap: `v0.1-roadmap.md`, Fase 3.
> Segurança: `security-e2ee.md` (seção 4) e skill `e2ee-protocol` (seção "Anexo"). Base: ADR 003 e 004
> (S3 genérico, SeaweedFS no dev) e a spec `salas-chat.md` (salas, chaves por versão, mensagens).

## Objetivo

Uma pessoa anexa um arquivo a uma mensagem no celular e a outra o abre no desktop (e o inverso). O
arquivo é cifrado **no aparelho** antes de sair; o bucket só guarda blobs cifrados; o servidor só
autoriza e assina URLs, e nunca vê bytes de arquivo, nome, tipo nem a chave do arquivo.

## Decisões já tomadas

| # | Decisão | Valor |
| - | ------- | ----- |
| F1 | Onde os bytes trafegam | **Direto aparelho ↔ bucket** por Presigned URL (ADR 003). O servidor nunca recebe o arquivo |
| F2 | Chave do arquivo | **FileKey** AES-256 aleatória **por anexo**, dentro dos metadados cifrados com a RoomKey da versão da mensagem. Remover alguém da sala (rotação) não expõe anexos novos |
| F3 | Chave do objeto no bucket | opaca, `rooms/<roomId>/<uuid>` (sem nome nem extensão); emitida **pelo servidor** |
| F4 | Quem lê o anexo | só quem pode ler a **mensagem** (mesma regra do histórico: membro, versão ≥ a da entrada). Sem a mensagem não há FileKey |
| F5 | Um anexo por mensagem | a mensagem pode ter legenda (o texto cifrado de sempre) |
| F6 | Tamanho máximo (era A1) | **100 MiB**, como o Signal (`MAX_ATTACHMENT_BYTES`, já no código). O AES-GCM é de uma passada: o arquivo inteiro fica na memória ao cifrar e decifrar, então o uso de memória no celular real é verificado na fase 11. Arquivos maiores (até GB) pedem o formato **em blocos**, que muda o blob: fica para uma fase futura |

## Modelo de cifragem

```
mensagem (já existe)   ciphertext = texto/legenda, cifrado com a RoomKey (AAD de roteamento)
                       attachmentKey = rooms/<roomId>/<uuid>            (claro: é só um id opaco)
                       attachmentMetaEncrypted = AES-GCM(RoomKey, JSON { v:1, name, mime, size, fileKey })
blob no bucket         iv(12) ‖ AES-GCM(FileKey, bytes do arquivo)
```

- **AAD do blob:** `myrooms:file:v1:<roomId>:<attachmentKey>`: trocar um blob por outro (mesmo com a
  FileKey certa) ou movê-lo de sala quebra a tag.
- **AAD dos metadados:** `myrooms:att-meta:v1:<roomId>:<keyVersion>:<senderId>:<attachmentKey>`:
  os metadados só abrem naquela mensagem, versão, remetente e objeto.
- `size` nos metadados é o tamanho do arquivo **claro**; depois de decifrar, o cliente confere que
  bate (defesa contra truncamento).
- Ficam **visíveis** ao servidor e ao bucket: o tamanho do blob, o horário do envio e a sala. Não há
  preenchimento (padding) nesta fase. Isso entra em `security-e2ee.md`.

## Decisões em aberto

| # | Decisão | Recomendação |
| - | ------- | ------------ |
| A2 | Prévia de imagem | **não na v0.1**: o anexo é sempre um cartão `[arquivo] nome · tamanho [baixar]`. Prévia entra depois (decifra sob demanda) |
| A3 | Como anexar | botão `[+]` no compositor escolhe o arquivo e mostra uma **etiqueta** (nome, tamanho, `[x]` para tirar) acima do campo; o `↵` envia arquivo + legenda opcional |
| A4 | Seletor no celular | só `expo-document-picker` (Arquivos; no Android cobre fotos). Galeria própria (`expo-image-picker`) fica para depois |
| A5 | S3 nos testes de integração | contêiner **SeaweedFS** (mesma imagem do dev, `testcontainers`): o teste fala com um S3 real, sem mock |

## Comportamento (a spec)

Legenda: `S.` servidor (integração, Postgres, Valkey, WebSocket e **S3 reais**), `C.` crypto-core,
`L.` lógica de cliente (`client-core`), `U.` interface (story e à mão).

### Pedir URL (`POST /api/storage/presign`)

Corpo: `{ op: 'put', roomId, size }` ou `{ op: 'get', roomId, key }`. Resposta
`{ url, key, expiresAt, headers }` (`headers` = o que o `PUT` precisa mandar).

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 1 | S. Ana é membro da sala | `put` com `size` válido | `200`; `key` = `rooms/<roomId>/<uuid>`; `expiresAt` em ~300 s; um `PUT` real na `url` com exatamente `size` bytes e os `headers` grava o objeto |
| 2 | S. Mesma URL | `PUT` com **outro** tamanho, ou sem os `headers` | o bucket recusa; nada é gravado |
| 3 | S. Ana não é membro (ou a sala não existe) | `put` ou `get` | `404 NOT_FOUND`, igual nos dois casos |
| 4 | S. `size` zero, negativo, fracionário, acima do máximo (F6), `roomId` mal formado, `op` desconhecido | pedir | `400 VALIDATION_ERROR` |
| 5 | S. DM cuja amizade acabou | `put` | `403 NOT_FRIENDS` (mesma regra do `message.send`) |
| 6 | S. Sem sessão | pedir | `401` |
| 7 | S. Mais de 30 pedidos por minuto por pessoa | pedir | `429 RATE_LIMITED` nos excedentes |
| 8 | S. `put` concedido | o servidor registra a chave | fica guardado (Valkey, TTL 1 h) **quem** pediu, a sala e o `size` |
| 9 | S. Mensagem de Ana com anexo, Bia na sala | Bia pede `get` da `key` | `200`; um `GET` real devolve os mesmos bytes do `PUT` |
| 10 | S. `key` que nenhuma mensagem da sala usa (inclusive upload pendente) | `get` | `404 NOT_FOUND`; nunca assina objeto arbitrário |
| 11 | S. `key` de uma sala A pedida com `roomId` da sala B | `get` | `404 NOT_FOUND` |
| 12 | S. Caio entrou na v2; a mensagem com anexo é da v1 | Caio pede `get` | `404 NOT_FOUND` (igual ao histórico, F4) |
| 13 | S. Edu foi removido da sala | pede `get` de um anexo antigo | `404 NOT_FOUND` |

### Mensagem com anexo (WebSocket `message.send`)

`message.send` ganha `attachmentKey` e `attachmentMetaEncrypted`, **os dois ou nenhum**.

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 14 | S. Ana pediu `put`, subiu o blob e está na sala | envia com `attachmentKey` + `attachmentMetaEncrypted` | grava; Bia e os outros aparelhos de Ana recebem `message.new` com os dois campos |
| 15 | S. `attachmentKey` que o servidor nunca emitiu, emitida a **outra pessoa**, ou de **outra sala** | enviar | `error { code: 'INVALID_ATTACHMENT' }`; nada é gravado |
| 16 | S. `attachmentKey` já usada por **outra** mensagem | enviar | `error { code: 'INVALID_ATTACHMENT' }` (índice único). O mesmo `id` reenviado é idempotente, como na spec de salas (34) |
| 17 | S. Chave emitida mas o objeto **não está** no bucket (upload não terminou), ou tem tamanho diferente do pedido | enviar | `error { code: 'INVALID_ATTACHMENT' }`; o servidor confere com `HeadObject` |
| 18 | S. Só um dos dois campos, `attachmentMetaEncrypted` que não é Base64 ou maior que 2 KB | enviar | `error { code: 'INVALID_EVENT' }` |
| 19 | S. Anexo enviado numa versão que não é a atual | enviar | `error { code: 'STALE_KEY_VERSION' }` (como no 37 da spec de salas) |
| 20 | S. Histórico com mensagens de anexo | `GET /api/rooms/:id/messages` | traz `attachmentKey` e `attachmentMetaEncrypted` |
| 21 | S. Anexo enviado | olhar o banco e o bucket | a coluna de metadados não contém o nome nem o tipo; o objeto é diferente dos bytes do arquivo e sem o nome |
| 22 | S. Chave consumida por uma mensagem | o registro de "emitida" | é apagado (cada chave serve a uma mensagem só) |

### Limpeza

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 23 | S. Admin exclui o grupo | `DELETE /api/rooms/:id` | os objetos de `rooms/<roomId>/` saem do bucket; se o bucket falhar, a sala **ainda é excluída** e o erro é registrado no log (a varredura limpa depois) |
| 24 | S. Objetos em `rooms/` mais velhos que o prazo (24 h), sem mensagem que os use | `pnpm --filter @myrooms/server storage:sweep` | apaga só esses; mostra quantos e quantos bytes |
| 25 | S. Objeto usado por uma mensagem, ou mais novo que o prazo | varredura | **nunca** apaga |
| 26 | S. Varredura com `--dry-run` | rodar | só lista; não apaga nada |

### crypto-core

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 27 | C. FileKey, `roomId`, `attachmentKey` e bytes (de 0 a vários MiB) | `encryptAttachment` e `decryptAttachment` | devolve os mesmos bytes; o blob é `iv ‖ ct`; o IV é novo a cada chamada |
| 28 | C. Mesmo blob | abrir com outra FileKey, outra sala ou outra `attachmentKey` | falha (AAD) |
| 29 | C. Blob adulterado em 1 byte, truncado ou menor que o IV | abrir | falha, sem devolver nada |
| 30 | C. Metadados `{ name, mime, size, fileKey }` | `encryptAttachmentMeta` e `decryptAttachmentMeta` | devolve os mesmos; falha se sala, versão, remetente ou `attachmentKey` mudarem |
| 31 | C. Nome com mais de 255 caracteres, `size` negativo ou maior que o máximo | cifrar | erro antes de cifrar |
| 32 | C. Metadados cujo JSON não tem a forma certa (campo faltando, `v` desconhecido) | abrir | falha |

### Lógica de cliente (`client-core`)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 33 | L. Arquivo maior que o máximo | `attach` | recusa na hora, sem cifrar nem ir à rede: "arquivo grande demais (máx. 100 MB)." |
| 34 | L. Arquivo e legenda | `attach(roomId, file, caption)` | gera FileKey, cifra o arquivo, pede `put`, faz o `PUT`, cifra os metadados e envia a mensagem; aparece **na hora** como `enviando` e vira `enviada` com o `message.new` do mesmo `id` |
| 35 | L. `presign` falha (404, 403, 429) | `attach` | mensagem `falhou` com o motivo na voz da marca; `[tentar de novo]` refaz o fluxo com o **mesmo `id`** e uma chave nova |
| 36 | L. O `PUT` falha ou a conexão cai | `attach` | `falhou`; nada foi anexado à mensagem; tentar de novo refaz o `PUT` |
| 37 | L. `STALE_KEY_VERSION` | enviar | busca as chaves, **recifra só os metadados** (o blob não muda) e reenvia uma vez; se falhar de novo, `falhou` |
| 38 | L. Chega mensagem com anexo | receber | decifra os metadados e mostra o cartão (nome, tamanho) **sem baixar o blob**; o texto/legenda segue como mensagem normal |
| 39 | L. Metadados que não abrem | receber | cartão `[anexo ilegível]`; a lista não quebra |
| 40 | L. Baixar | `download(roomId, messageId)` | pede `get`, faz o `GET`, decifra com a FileKey, confere `size` e devolve `{ name, mime, bytes }`; estados `baixando`, `pronto` e `falhou` |
| 41 | L. Blob adulterado, truncado ou `size` que não confere | baixar | `falhou` com "arquivo corrompido"; **nunca** devolve bytes parciais |
| 42 | L. URL expirada (`403` do bucket) | baixar | pede uma `get` nova e tenta **uma** vez |
| 43 | L. Nome vindo da mensagem | `safeFileName` antes de salvar | sem `/`, `\`, `..`, caracteres de controle ou nome reservado; até 120 caracteres; vazio vira `arquivo` |
| 44 | L. Sair da conta ou bloquear o cofre | `lock` | FileKeys, metadados decifrados e bytes baixados saem da memória |

### Interface (verificação por story e à mão)

| # | Regra |
| - | ----- |
| 45 | U. Compositor: `[+]` abre o seletor; a etiqueta mostra nome e tamanho com `[x]`; arquivo recusado mostra o motivo; o `↵` continua quadrado 1x1 e simétrico (desktop e mobile) |
| 46 | U. Balão com anexo: cartão `[arquivo] nome · 2,3 MB [baixar]`, o estado (`enviando`, `falhou`, `baixando`, `pronto`) em texto, nunca só por cor; nome longo corta no fim; o nome é sempre **texto** (nunca vira link nem HTML) |
| 47 | U. Desktop: `<input type="file">` no renderer; salvar abre o diálogo do sistema (processo principal) e grava onde a pessoa escolher |
| 48 | U. Mobile: seletor de Arquivos; baixar grava no cache, abre a folha de compartilhar e **apaga o arquivo do cache** depois |
| 49 | U. Teclado, foco e leitor de tela: `[+]`, `[x]`, `[baixar]` e `[tentar de novo]` com rótulo; o cartão não depende de cor |

## Contrato

- **Rota nova:** `POST /api/storage/presign` (sessão) → `200 { url, key, expiresAt, headers }`;
  erros `400 VALIDATION_ERROR`, `401`, `403 NOT_FRIENDS`, `404 NOT_FOUND`, `429 RATE_LIMITED`. Entra em
  `api.md` no mesmo PR. A rota de `calls` continua planejada.
- **WS:** `message.send` ganha `attachmentKey` e `attachmentMetaEncrypted` (opcionais, juntos).
  Código de erro novo: `INVALID_ATTACHMENT`. `message.new` já carrega os campos.
- **Schemas** (`shared-types`): `presignInputSchema` (união por `op`), `presignedUrlSchema` ganha
  `headers`; `sendMessageInputSchema` ganha os campos com a regra "os dois ou nenhum" e
  `ATTACHMENT_META_MAX_CHARS` (2.048); `MAX_ATTACHMENT_BYTES` (F6, 100 MiB). A regra de "máximo de anexo" hoje
  é uma constante compartilhada, não variável de ambiente: a doc do `security-e2ee.md` é corrigida.
- **Banco (migration):** as colunas `attachment_key` e `attachment_meta_encrypted` já existem; vem um
  **índice único parcial** em `attachment_key` (onde não é nulo).
- **Valkey:** `upload:<key>` → `{ userId, roomId, size }`, TTL 1 h (registro de emitida; item 8).
- **Servidor `storage`:** o `createStorageService` ganha `headObject`, `deleteObjects` e
  `listObjects`; novo `storage:sweep` (script do pacote) e variável `ATTACHMENT_ORPHAN_HOURS` (24).
- **Bucket, CORS e limpeza (documentado em ADR 012):** os envios e downloads saem do **processo
  principal** do desktop e do `fetch` nativo do mobile, então **não passam por CORS** na v0.1. Para
  um cliente de navegador no futuro, a doc traz o JSON de CORS por provedor (SeaweedFS, R2, AWS).
  Órfãos (upload sem mensagem, sala excluída com falha) saem pelo `storage:sweep`, que a operação
  agenda (cron) e que também pode ser trocado por uma lifecycle rule do provedor.
- **Impacto em E2EE:** adiciona o segredo `FileKey` (só dentro dos metadados cifrados, nunca em claro
  nem no log), os AADs novos acima e a lista do que continua visível (tamanho, horário, sala).
  Atualiza `security-e2ee.md`, a skill `e2ee-protocol` e a nova ADR 012.
- **Dependências:** `expo-document-picker` e `expo-file-system`/`expo-sharing` no mobile
  (`pnpm expo install`); nada novo no desktop. `@aws-sdk/*` já existe no server.

## Plano faseado (TDD)

Cada fase é um ciclo **vermelho → verde → refatora**, termina com `pnpm quality` verde e vira um PR
empilhado (merge de cima para baixo).

| Fase | Entrega | Testes (escritos primeiro) | Camada |
| ---- | ------- | -------------------------- | ------ |
| 1 | `shared-types`: `presign`, `send` com anexo, limites; migration do índice único | specs dos schemas, `attachments-schema.int.spec.ts` | unitário + integração |
| 2 | Server `storage`: `headObject`, `deleteObjects`, `listObjects` contra o S3 real (SeaweedFS no testcontainers, A5) | `storage-service.int.spec.ts` | integração |
| 3 | Server: `POST /api/storage/presign` (1 a 13) | `storage-presign.int.spec.ts` | integração |
| 4 | Server: `message.send` com anexo e histórico (14 a 22) | `messages-attachments.int.spec.ts` | integração |
| 5 | Server: limpeza na exclusão do grupo e `storage:sweep` (23 a 26) | `storage-sweep.int.spec.ts`, `room-delete.int.spec.ts` | integração |
| 6 | `crypto-core`: `encryptAttachment`/`decryptAttachment` e metadados (27 a 32) | `attachment-crypto.spec.ts` | unitário |
| 7 | `client-core`: `attach`, `download`, `safeFileName`, estados e `lock` (33 a 44) | specs próprios | unitário |
| 8 | Design system web: compositor com `[+]`, etiqueta, cartão de anexo + stories (45 a 46, 49) | stories com a11y | visual |
| 9 | Desktop: seletor, ponte IPC de salvar, diálogo do sistema (47) | verificação à mão + `quality` | UI |
| 10 | Design system nativo: os mesmos componentes + stories | stories | visual |
| 11 | Mobile: seletor de Arquivos, cache e compartilhar (48) (um aparelho por vez) | verificação à mão + `quality` | UI |
| 12 | Docs: `api.md`, `security-e2ee.md`, e2ee skill, `design-system.md`, ADR 012, roadmap, pisos de cobertura | — | docs |

## Fora de escopo

Arquivos em blocos, acima de 100 MiB, e retomada de envio (F6); prévia de imagem e miniatura (A2); vários anexos por
mensagem; galeria própria (A4); barra de porcentagem de envio; arrastar e soltar; cota de espaço por
sala ou pessoa; antivírus (o servidor não vê o conteúdo); preenchimento para esconder o tamanho;
baixar tudo de uma sala; editar ou apagar o anexo de uma mensagem enviada.

## Critérios de aceite

- [ ] Todas as linhas da tabela de comportamento têm teste (ou story/verificação à mão, nas de interface).
- [ ] Um arquivo enviado do celular abre no desktop, e o contrário; os bytes batem.
- [ ] Um arquivo de 100 MiB sobe e baixa no celular real sem o app ser encerrado por falta de memória (F6).
- [ ] O bucket só tem blobs cifrados: nem o nome nem o conteúdo aparecem em claro (item 21).
- [ ] Quem não é membro, quem foi removido e quem entrou depois da mensagem não conseguem uma URL (10 a 13).
- [ ] Cobertura por pacote não caiu abaixo do piso (e só sobe).
- [ ] `api.md`, `security-e2ee.md`, a skill e a ADR 012 atualizados; `pnpm quality` verde.
