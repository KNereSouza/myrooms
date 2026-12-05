import type { AllowedEmail, Role } from '@myrooms/shared-types';
import { desc, eq } from 'drizzle-orm';
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

/** Persistência de `allowed_emails` (quem pode criar conta). */
export interface AllowlistStore {
  list(): Promise<AllowedEmail[]>;
  findById(id: string): Promise<AllowedEmail | null>;
  /** Insere; retorna `null` se o e-mail já estiver na lista. */
  insert(entry: { email: string; role: Role; addedBy: string }): Promise<AllowedEmail | null>;
  remove(id: string): Promise<boolean>;
}

type Row = typeof schema.allowedEmails.$inferSelect;

function toDto(row: Row): AllowedEmail {
  return { ...row, createdAt: row.createdAt.toISOString() };
}

/** `AllowlistStore` no Postgres. O `ON CONFLICT DO NOTHING` torna o convite idempotente e atômico. */
export function drizzleAllowlistStore(db: Db): AllowlistStore {
  const t = schema.allowedEmails;
  return {
    async list() {
      const rows = await db.select().from(t).orderBy(desc(t.createdAt));
      return rows.map(toDto);
    },
    async findById(id) {
      const [row] = await db.select().from(t).where(eq(t.id, id)).limit(1);
      return row ? toDto(row) : null;
    },
    async insert(entry) {
      const [row] = await db.insert(t).values(entry).onConflictDoNothing().returning();
      return row ? toDto(row) : null;
    },
    async remove(id) {
      const removed = await db.delete(t).where(eq(t.id, id)).returning({ id: t.id });
      return removed.length > 0;
    },
  };
}
