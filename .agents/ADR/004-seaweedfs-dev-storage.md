# ADR 004 — SeaweedFS como object storage S3 local/self-hosted (substitui MinIO)

- **Status:** Aceito · Atualiza o [ADR 003](003-s3-generic-storage.md) (só o provedor de dev/self-hosted)
- **Data:** 2026-11-28

## Contexto

O ADR 003 e o blueprint previam o MinIO (`minio/minio:latest`) como S3 local. A edição comunitária
do MinIO deixou de ser mantida e as imagens `minio/minio` e `minio/mc` não estão mais disponíveis
no Docker Hub (`pull access denied`), o que quebrava o `pnpm infra:up`.

## Decisão

Usar o **SeaweedFS** (`chrislusf/seaweedfs`, Apache-2.0) como backend S3 de desenvolvimento e
opção self-hosted:

- Um único container `weed server -s3` (master + volume + filer + gateway S3) em `infra/docker-compose.yml`.
- Credenciais via `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY` (o gateway as usa como identidade admin quando não há `-s3.config`).
- Bucket inicial criado pelo serviço `seaweedfs-init` (`weed shell` → `s3.bucket.create`, idempotente).
- Nenhuma mudança de código: o `features/storage` continua usando só `@aws-sdk/client-s3` (ADR 003).

| Provedor  | `S3_ENDPOINT`           | `S3_REGION` | `S3_FORCE_PATH_STYLE` |
| --------- | ----------------------- | ----------- | --------------------- |
| SeaweedFS | `http://localhost:8333` | `us-east-1` | `true`                |

Portas locais: `8333` (S3), `8888` (filer, UI web para navegar), `9333` (master, status).

## Alternativas consideradas

- **Garage** (AGPL-3.0): leve e bom para multi-site, mas a configuração inicial (layout, chaves via CLI) é mais trabalhosa e a licença é copyleft.
- **RustFS** (Apache-2.0): compatível com a API e o console do MinIO, mas ainda é jovem.
- **Imagens antigas do MinIO / builds próprios:** sem atualizações de segurança.

## Consequências

- ✅ `pnpm infra:up` volta a funcionar só com imagens públicas mantidas, e com licença permissiva.
- ✅ Também serve como opção de produção self-hosted (escala horizontalmente com master/volume/filer separados).
- ⚠️ O SeaweedFS não implementa toda a API S3. Presigned PUT/GET, que é o que usamos, é suportado. Recursos avançados (lifecycle, object lock) precisam ser verificados caso a caso.
- ⚠️ Sem `-s3.config`, só existe uma identidade (admin). Em produção self-hosted, configure identidades com permissões mínimas.
