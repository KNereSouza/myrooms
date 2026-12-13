import { resolve } from 'node:path';
import { ListBucketsCommand, S3Client } from '@aws-sdk/client-s3';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { type StartedValkeyContainer, ValkeyContainer } from '@testcontainers/valkey';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { GenericContainer, type StartedTestContainer, Wait } from 'testcontainers';
import type { TestProject } from 'vitest/node';

/** Imagens iguais às de produção/dev (`infra/docker-compose.yml`). */
const POSTGRES_IMAGE = 'postgres:19-alpine';
const VALKEY_IMAGE = 'valkey/valkey:9.2-alpine';
const SEAWEED_IMAGE = 'chrislusf/seaweedfs:latest';
const LIVEKIT_IMAGE = 'livekit/livekit-server:latest';
/** Chaves do LiveKit de teste (o segredo precisa de 32 caracteres, como o env do app exige). */
export const LIVEKIT_TEST = {
  apiKey: 'testkey',
  apiSecret: 'test-secret-test-secret-test-secret-01',
};
/** Credenciais do S3 de teste (o gateway as usa como identidade admin). */
export const S3_TEST = { accessKeyId: 'test', secretAccessKey: 'test-secret', region: 'us-east-1' };
export const TEMPLATE_DB = 'myrooms_template';

declare module 'vitest' {
  export interface ProvidedContext {
    /** URL de admin do Postgres (banco `postgres`), para criar um banco por arquivo de teste. */
    pgAdminUrl: string;
    /** Host/porta do Valkey; cada arquivo usa um índice de banco próprio. */
    valkeyUrl: string;
    /** Endpoint S3 (SeaweedFS real); cada arquivo de teste cria o próprio bucket. */
    s3Url: string;
    /** LiveKit real (SFU); as chamadas criam e derrubam salas nele. */
    livekitUrl: string;
  }
}

let postgres: StartedPostgreSqlContainer | undefined;
let valkey: StartedValkeyContainer | undefined;
let seaweed: StartedTestContainer | undefined;
let livekit: StartedTestContainer | undefined;

/** O gateway S3 do SeaweedFS sobe depois do contêiner: espera até ele responder. */
async function waitForS3(endpoint: string): Promise<void> {
  const client = new S3Client({
    endpoint,
    region: S3_TEST.region,
    forcePathStyle: true,
    credentials: { accessKeyId: S3_TEST.accessKeyId, secretAccessKey: S3_TEST.secretAccessKey },
  });
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      await client.send(new ListBucketsCommand({}));
      return;
    } catch (error) {
      if (Date.now() > deadline) {
        throw new Error('o S3 do SeaweedFS não respondeu em 60 s', { cause: error });
      }
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

/**
 * Sobe **um** Postgres e **um** Valkey para toda a suíte de integração e aplica as migrations
 * reais num banco-modelo. Cada arquivo de teste clona o modelo (`CREATE DATABASE … TEMPLATE`),
 * então roda isolado, em paralelo, sem reaplicar as migrations.
 */
export async function setup(project: TestProject): Promise<void> {
  [postgres, valkey, seaweed, livekit] = await Promise.all([
    new PostgreSqlContainer(POSTGRES_IMAGE).start(),
    new ValkeyContainer(VALKEY_IMAGE).start(),
    new GenericContainer(SEAWEED_IMAGE)
      .withCommand([
        'server',
        '-dir=/data',
        '-ip=127.0.0.1',
        '-ip.bind=0.0.0.0',
        '-s3',
        '-s3.port=8333',
      ])
      .withEnvironment({
        AWS_ACCESS_KEY_ID: S3_TEST.accessKeyId,
        AWS_SECRET_ACCESS_KEY: S3_TEST.secretAccessKey,
      })
      .withExposedPorts(8333)
      .withWaitStrategy(Wait.forListeningPorts())
      .start(),
    new GenericContainer(LIVEKIT_IMAGE)
      .withEnvironment({ LIVEKIT_KEYS: `${LIVEKIT_TEST.apiKey}: ${LIVEKIT_TEST.apiSecret}` })
      .withCommand(['--bind', '0.0.0.0'])
      .withExposedPorts(7880)
      .withWaitStrategy(Wait.forListeningPorts())
      .start(),
  ]);
  const s3Url = `http://${seaweed.getHost()}:${seaweed.getMappedPort(8333)}`;
  await waitForS3(s3Url);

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
  project.provide('s3Url', s3Url);
  project.provide('livekitUrl', `ws://${livekit.getHost()}:${livekit.getMappedPort(7880)}`);
}

export async function teardown(): Promise<void> {
  await Promise.all([postgres?.stop(), valkey?.stop(), seaweed?.stop(), livekit?.stop()]);
}

export function withDatabase(url: string, database: string): string {
  const next = new URL(url);
  next.pathname = `/${database}`;
  return next.toString();
}
