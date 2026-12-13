import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { z } from 'zod';

/**
 * Aplica as migrations (`apps/server/drizzle/`) ao banco. Roda como passo único antes do server no
 * container (`node dist/scripts/migrate.mjs`), sem depender do `drizzle-kit` (que é só de desenvolvimento).
 * Pasta de migrations: `MIGRATIONS_DIR` (padrão `./drizzle`, relativa ao diretório de execução).
 */
const databaseUrl = z.url().parse(process.env.DATABASE_URL);
const migrationsFolder = process.env.MIGRATIONS_DIR ?? './drizzle';

const pool = new Pool({ connectionString: databaseUrl });
try {
  await migrate(drizzle({ client: pool }), { migrationsFolder });
  process.stdout.write('migrations aplicadas\n');
} finally {
  await pool.end();
}
