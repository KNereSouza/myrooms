# ADR 003 — Object storage genérico S3 com Presigned URLs

- **Status:** Aceito — provedor de dev atualizado pelo [ADR 004](004-seaweedfs-dev-storage.md) (MinIO → SeaweedFS)
- **Data:** 2026-11-28

## Contexto

Anexos precisam ser armazenados de forma barata, portável (self-hosted ou gerenciado) e sem que o
servidor de aplicação vire gargalo de banda ou tenha acesso ao conteúdo.

## Decisão

- Usar **somente a API S3** via `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`, encapsulada em `apps/server/src/features/storage` (`createStorageService`).
- Provedores suportados por configuração: **MinIO** (dev local / self-hosted), **Cloudflare R2**, **AWS S3**. Variáveis: `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET_NAME`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE`.
- Upload/download **direto do cliente para o bucket** com **Presigned PUT/GET** de curta duração. O servidor só autoriza e assina.
- Arquivos chegam ao bucket **já cifrados** (AES-256-GCM no cliente, ver ADR 002). Chaves de objeto opacas: `rooms/<roomId>/<uuid>`, sem nome/extensão.

| Provedor | `S3_ENDPOINT`                                  | `S3_REGION` | `S3_FORCE_PATH_STYLE` |
| -------- | ---------------------------------------------- | ----------- | --------------------- |
| MinIO    | `http://localhost:9000`                         | `us-east-1` | `true`                |
| R2       | `https://<account-id>.r2.cloudflarestorage.com` | `auto`      | `true` ou `false`     |
| AWS S3   | *(vazio)*                                       | ex. `sa-east-1` | `false`           |

## Consequências

- ✅ Troca de provedor sem mudança de código; dev local idêntico à produção.
- ✅ Banda de arquivos não passa pelo Fastify.
- ✅ Bucket vazado expõe só blobs cifrados.
- ⚠️ CORS do bucket precisa permitir `PUT`/`GET` das origens dos clientes (configurar por provedor).
- ⚠️ Recursos específicos de provedor (ex.: R2 bindings, S3 Object Lambda) ficam fora de escopo.
- ⚠️ Remoção de anexos órfãos (upload sem mensagem) exige job de limpeza futuro (lifecycle rule ou varredura).
