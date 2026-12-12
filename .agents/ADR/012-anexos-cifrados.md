# ADR 012: Anexos cifrados (FileKey por anexo, transferência direta e limite de 100 MiB)

- Status: aceita
- Data: 2026-12-12

## Contexto

A Fase 3 entrega anexos de arquivo nas conversas, mantendo o servidor sem acesso ao conteúdo, ao nome
nem ao tipo. Spec: [`anexos.md`](../specs/anexos.md). Base: ADR [003](003-s3-generic-storage.md) (S3
genérico) e [011](011-salas-e-chat-e2ee.md) (salas, RoomKey por versão).

## Decisão

1. **FileKey (AES-256) por anexo**, aleatória, guardada **dentro dos metadados cifrados com a RoomKey**
   da versão da mensagem. Remover alguém da sala (rotação) não expõe anexos novos, e quem não pode ler
   a mensagem não tem a FileKey.
2. **Blob** = `iv(12) ‖ AES-256-GCM(FileKey, bytes)` com AAD `myrooms:file:v1:<roomId>:<attachmentKey>`.
   **Metadados** `{ v:1, name, mime, size, fileKey }` com AAD
   `myrooms:att-meta:v1:<roomId>:<keyVersion>:<senderId>:<attachmentKey>`. O `size` dos metadados é o
   tamanho claro e o cliente confere depois de decifrar.
3. **Transferência direta aparelho ↔ bucket** por Presigned URL; o servidor só autoriza e assina
   (`POST /api/storage/presign`), registra no Valkey quem pediu a chave (`upload:<key>`, TTL 1 h) e
   confere o tamanho do objeto ao receber a mensagem. A chave do objeto é opaca e emitida pelo servidor
   (`rooms/<roomId>/<uuid>`), e cada chave serve a uma mensagem só.
4. **Limite de 100 MiB, em uma passada** (como o Signal), constante compartilhada `MAX_ATTACHMENT_BYTES`
   (não é variável de ambiente). O `put` pede o tamanho do blob (arquivo + 28 bytes). Arquivos maiores
   exigiriam cifra **em blocos**, que muda o formato do blob: fica para uma fase futura.
5. **Um anexo por mensagem**, com legenda opcional (o texto cifrado de sempre); o anexo é sempre um cartão
   `[arquivo] nome · tamanho [baixar]` (sem prévia de imagem na v0.1).
6. **CORS não é necessário nos clientes atuais:** o desktop transfere a partir do processo principal do
   Electron (que só usa URLs recebidas do `presign`, `guardStorage`) e o celular usa o `fetch` nativo.
   Só um cliente web que transferisse direto exigiria CORS no bucket, a ser configurado por provedor.
7. **Arquivo claro só onde a pessoa mandar:** desktop, diálogo "salvar como" do sistema; celular, cache do
   app + folha de compartilhar, com a cópia apagada ao terminar (mesmo em falha). Nomes saneados
   (`safeFileName`: separadores, `..`, controles, bidi e nomes reservados do Windows).
8. **Limpeza de órfãos:** excluir o grupo apaga os objetos da sala (falha do bucket não impede a exclusão);
   `storage:sweep` apaga o que está em `rooms/` sem mensagem e mais velho que `ATTACHMENT_ORPHAN_HOURS`
   (padrão 24, mínimo 2), com `--dry-run`. Para produção: agende como cron ou use lifecycle do provedor.
9. **Lógica nos pacotes compartilhados**: `crypto-core` (`attachment-crypto`), `client-core` (`attach`,
   `download`, estados, `safeFileName`, `createStorageApi`), `ui` e `ui-native` (compositor com `[+]`,
   etiqueta e cartão). As telas só ligam os stores e o seletor/salvamento do sistema.

## Consequências

- ✅ Bucket vazado ou servidor curioso veem só blobs cifrados; nome, tipo e FileKey nunca saem do aparelho.
- ✅ Bytes de arquivo não passam pelo Fastify.
- ⚠️ Ficam visíveis o tamanho do blob, o horário e a sala; sem padding nesta fase.
- ⚠️ Em uma passada, o arquivo inteiro fica na memória ao cifrar e decifrar (verificar no aparelho real).
- ⚠️ Sem retomada de envio, sem barra de progresso e sem cota de espaço por sala ou pessoa.
