import { resolve } from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { type StartedValkeyContainer, ValkeyContainer } from '@testcontainers/valkey';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import type { TestProject } from 'vitest/node';

/** Imagens iguais às de produção/dev (`infra/docker-compose.yml`). */
const POSTGRES_IMAGE = 'postgres:19-alpine';
const VALKEY_IMAGE = 'valkey/valkey:9.2-alpine';
export const TEMPLATE_DB = 'myrooms_template';

declare module 'vitest' {
  export interface ProvidedContext {
    /** URL de admin do Postgres (banco `postgres`), para criar um banco por arquivo de teste. */
    pgAdminUrl: string;
    /** Host/porta do Valkey; cada arquivo usa um índice de banco próprio. */
    valkeyUrl: string;
  }
}

let postgres: StartedPostgreSqlContainer | undefined;
let valkey: StartedValkeyContainer | undefined;

/**
 * Sobe **um** Postgres e **um** Valkey para toda a suíte de integração e aplica as migrations
 * reais num banco-modelo. Cada arquivo de teste clona o modelo (`CREATE DATABASE … TEMPLATE`),
 * então roda isolado, em paralelo, sem reaplicar as migrations.
 */
export async function setup(project: TestProject): Promise<void> {
  [postgres, valkey] = await Promise.all([
    new PostgreSqlContainer(POSTGRES_IMAGE).start(),
    new ValkeyContainer(VALKEY_IMAGE).start(),
  ]);

  const adminUrl = postgres.getConnectionUri();
  const admin = new Pool({ connectionString: adminUrl });
  await admin.query(`CREATE DATABASE ${TEMPLATE_DB}`);
  await admin.end();

  const templateUrl = withDatabase(adminUrl, TEMPLATE_DB);
  const pool = new Pool({ connectionString: templateUrl });
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: resolve(import.meta.dirname, '../../drizzle'),
  });
  await pool.end(); // o modelo não pode ter conexões abertas para ser clonado

  project.provide('pgAdminUrl', adminUrl);
  project.provide('valkeyUrl', valkey.getConnectionUrl());
}

export async function teardown(): Promise<void> {
  await Promise.all([postgres?.stop(), valkey?.stop()]);
}

export function withDatabase(url: string, database: string): string {
  const next = new URL(url);
  next.pathname = `/${database}`;
  return next.toString();
}
