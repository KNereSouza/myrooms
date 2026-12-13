import { eq } from 'drizzle-orm';
import { pino } from 'pino';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { seedInitialAdmin } from '../../../src/features/auth/seed-initial-admin';
import { schema } from '../../../src/shared/db/index';
import { startTestApp, type TestApp } from '../../support/test-app';

let t: TestApp;
const log = pino({ level: 'silent' });

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());

const rowsFor = (email: string) =>
  t.db.select().from(schema.allowedEmails).where(eq(schema.allowedEmails.email, email));

describe('seedInitialAdmin', () => {
  it('põe o e-mail normalizado na allowlist como admin', async () => {
    await seedInitialAdmin(t.db, '  Root@Example.com ', log);
    expect(await rowsFor('root@example.com')).toMatchObject([{ role: 'admin' }]);
  });

  it('é idempotente e promove um convite já existente a admin', async () => {
    await t.db.insert(schema.allowedEmails).values({ email: 'ana@example.com', role: 'user' });
    await seedInitialAdmin(t.db, 'ana@example.com', log);
    await seedInitialAdmin(t.db, 'ana@example.com', log);
    expect(await rowsFor('ana@example.com')).toMatchObject([{ role: 'admin' }]);
  });

  it('sem e-mail definido não semeia nada', async () => {
    const before = await t.db.select().from(schema.allowedEmails);
    await seedInitialAdmin(t.db, undefined, log);
    expect(await t.db.select().from(schema.allowedEmails)).toHaveLength(before.length);
  });
});
