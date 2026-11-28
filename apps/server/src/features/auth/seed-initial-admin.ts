import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';
import type { Logger } from '../../shared/logger';
import { normalizeEmail } from './allowlist-guard';

/** Garante que INITIAL_ADMIN_EMAIL exista em allowed_emails com role=admin (idempotente). */
export async function seedInitialAdmin(db: Db, email: string | undefined, log: Logger) {
  if (!email) {
    log.warn('INITIAL_ADMIN_EMAIL não definido — nenhum admin inicial será semeado');
    return;
  }
  await db
    .insert(schema.allowedEmails)
    .values({ email: normalizeEmail(email), role: 'admin' })
    .onConflictDoUpdate({ target: schema.allowedEmails.email, set: { role: 'admin' } });
  log.info({ email: normalizeEmail(email) }, 'admin inicial garantido na allowlist');
}
