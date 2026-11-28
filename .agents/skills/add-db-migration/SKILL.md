---
name: add-db-migration
description: Altera o schema do PostgreSQL via Drizzle ORM no apps/server e gera/aplica a migration SQL com drizzle-kit. Use ao criar/alterar tabelas, colunas, índices ou enums (allowed_emails, users, friendships, rooms, room_members, messages ou novas).
---

# Skill: alterar schema e criar migration (Drizzle)

## Onde fica cada coisa

| Arquivo                                   | Conteúdo                                                      |
| ----------------------------------------- | ------------------------------------------------------------- |
| `apps/server/src/shared/db/schema/auth.ts`| Tabelas do Better Auth (`users`, `sessions`, `accounts`, `verifications`) + campos E2EE do usuário |
| `apps/server/src/shared/db/schema/app.ts` | Tabelas de domínio + enums                                    |
| `apps/server/src/shared/db/schema/index.ts` | Reexporta tudo (é o `schema` do `drizzle.config.ts`)        |
| `apps/server/drizzle/`                    | Migrations SQL **geradas** + `meta/` (não editar à mão — bloqueado pelos hooks) |
| `apps/server/drizzle.config.ts`           | `casing: 'snake_case'`, `strict: true`                        |

## Checklist

- [ ] 1. Infra rodando: `pnpm infra:up`
- [ ] 2. Editar o schema TS (camelCase nas propriedades; o banco recebe snake_case)
- [ ] 3. Atualizar schemas Zod em `packages/shared-types` se a mudança afeta a API
- [ ] 4. Gerar: `pnpm --filter @myrooms/server db:generate --name <descricao_curta>`
- [ ] 5. **Revisar o SQL gerado** (destrutivo? rename virou drop+add? default em tabela grande?)
- [ ] 6. Aplicar: `pnpm --filter @myrooms/server db:migrate`
- [ ] 7. `pnpm agents:verify`
- [ ] 8. Commitar schema TS + pasta `drizzle/` juntos

## Convenções

```ts
import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import { users } from './auth';

export const things = pgTable(
  'things',                                   // plural, snake_case
  {
    id: uuid().primaryKey().defaultRandom(),  // tabelas próprias: UUID
    ownerId: text()                           // FK para users: text (id do Better Auth)
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('things_owner_idx').on(t.ownerId)],
);
```

- Sempre `timestamp({ withTimezone: true })`.
- Toda FK com `onDelete` explícito. Toda FK consultada com índice.
- Enums: `pgEnum` em `app.ts`, espelhado por `z.enum` em `shared-types`.
- Colunas de conteúdo do usuário são **sempre** blobs cifrados em Base64 (`text`) — nunca plaintext (ver `security-e2ee.md`). Documente com JSDoc o que está cifrado e com qual chave.

## Better Auth

Ao mudar campos de `users`/`sessions` ou atualizar o `better-auth`/plugins:
1. Rode `pnpm dlx @better-auth/cli generate --config apps/server/src/features/auth/auth.ts` em um diretório temporário e **compare** com `schema/auth.ts`.
2. Campos extras do usuário também precisam estar em `user.additionalFields` (`features/auth/auth.ts`) com `input: false` quando o cliente não pode escrevê-los no signup.

## Migrations destrutivas

Drop de coluna/tabela, mudança de tipo, `NOT NULL` em coluna existente: faça em **duas etapas**
(expand → migrar dados → contract) e peça confirmação ao humano antes de aplicar em ambiente compartilhado.
Nunca rode `drizzle-kit push` fora do dev local.
