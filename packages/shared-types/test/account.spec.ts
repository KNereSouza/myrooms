import { describe, expect, it } from 'vitest';
import { accountSessionSchema, revokeOthersResultSchema } from '../src/account';
import { changeVaultInputSchema } from '../src/users';

const session = {
  id: 's1',
  current: true,
  ipAddress: '203.0.113.7',
  userAgent: 'Mozilla/5.0',
  createdAt: '2026-12-06T12:00:00.000Z',
  lastSeenAt: '2026-12-06T13:00:00.000Z',
  expiresAt: '2026-12-13T12:00:00.000Z',
};

describe('accountSessionSchema', () => {
  it('aceita uma sessão completa e IP/user-agent nulos', () => {
    expect(accountSessionSchema.safeParse(session).success).toBe(true);
    expect(
      accountSessionSchema.safeParse({ ...session, ipAddress: null, userAgent: null }).success,
    ).toBe(true);
  });

  it('descarta o token se um server descuidado o enviasse (o contrato não o conhece)', () => {
    const parsed = accountSessionSchema.parse({ ...session, token: 'segredo' });

    expect('token' in parsed).toBe(false);
  });

  it('exige as datas em ISO', () => {
    expect(accountSessionSchema.safeParse({ ...session, lastSeenAt: 'ontem' }).success).toBe(false);
  });
});

describe('revokeOthersResultSchema', () => {
  it('aceita zero e recusa negativo ou fração', () => {
    expect(revokeOthersResultSchema.safeParse({ revoked: 0 }).success).toBe(true);
    expect(revokeOthersResultSchema.safeParse({ revoked: -1 }).success).toBe(false);
    expect(revokeOthersResultSchema.safeParse({ revoked: 1.5 }).success).toBe(false);
  });
});

describe('changeVaultInputSchema', () => {
  const body = {
    currentEncryptedPrivateKey: 'AAAA',
    encryptedPrivateKey: 'BBBB',
    keySalt: 'CCCC',
    keyParams: 'pbkdf2-sha256$600000',
  };

  it('aceita o corpo completo', () => {
    expect(changeVaultInputSchema.safeParse(body).success).toBe(true);
  });

  it('recusa campo a mais, em especial a chave pública (a identidade não muda por aqui)', () => {
    expect(changeVaultInputSchema.safeParse({ ...body, publicKey: 'AAAA' }).success).toBe(false);
  });

  it('recusa faltando campo e parâmetros mal formados', () => {
    expect(changeVaultInputSchema.safeParse({ ...body, keySalt: undefined }).success).toBe(false);
    expect(changeVaultInputSchema.safeParse({ ...body, keyParams: 'md5' }).success).toBe(false);
  });
});
