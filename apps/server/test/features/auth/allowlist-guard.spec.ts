import { describe, expect, it } from 'vitest';
import {
  type AllowlistLookup,
  EmailNotAllowedError,
  resolveAllowedRole,
} from '../../../src/features/auth/allowlist-guard';

const lookup: AllowlistLookup = async (email) =>
  email === 'admin@example.com' ? { email, role: 'admin' } : null;

describe('resolveAllowedRole', () => {
  it('retorna o papel do e-mail na allowlist (normalizando caixa e espaços)', async () => {
    await expect(resolveAllowedRole('  Admin@Example.com ', lookup)).resolves.toBe('admin');
  });

  it('bloqueia e-mail fora da allowlist', async () => {
    await expect(resolveAllowedRole('intruso@example.com', lookup)).rejects.toBeInstanceOf(
      EmailNotAllowedError,
    );
  });
});
