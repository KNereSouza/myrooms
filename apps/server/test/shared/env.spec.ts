import { describe, expect, it } from 'vitest';
import { loadEnv } from '../../src/shared/env';

const base = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  VALKEY_URL: 'redis://localhost:6379',
  BETTER_AUTH_URL: 'http://localhost:3000',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  LIVEKIT_URL: 'ws://localhost:7880',
  LIVEKIT_API_KEY: 'devkey',
  LIVEKIT_API_SECRET: 'y'.repeat(32),
  S3_BUCKET_NAME: 'bucket',
  S3_ACCESS_KEY_ID: 'a',
  S3_SECRET_ACCESS_KEY: 'b',
};

describe('loadEnv', () => {
  it('aplica defaults e converte tipos', () => {
    const env = loadEnv({ ...base, S3_FORCE_PATH_STYLE: 'true', CORS_ORIGINS: 'a, b' });
    expect(env.SERVER_PORT).toBe(3000);
    expect(env.S3_FORCE_PATH_STYLE).toBe(true);
    expect(env.CORS_ORIGINS).toEqual(['a', 'b']);
  });

  it('trata string vazia como ausente', () => {
    expect(loadEnv({ ...base, INITIAL_ADMIN_EMAIL: '' }).INITIAL_ADMIN_EMAIL).toBeUndefined();
  });

  it('falha com segredo curto', () => {
    expect(() => loadEnv({ ...base, BETTER_AUTH_SECRET: 'short' })).toThrow(/BETTER_AUTH_SECRET/);
  });

  it('CALL_TOKEN_TTL_SECONDS: 120 por padrão, entre 30 e 600 (token de chamada é curto)', () => {
    expect(loadEnv(base).CALL_TOKEN_TTL_SECONDS).toBe(120);
    expect(loadEnv({ ...base, CALL_TOKEN_TTL_SECONDS: '300' }).CALL_TOKEN_TTL_SECONDS).toBe(300);
    expect(() => loadEnv({ ...base, CALL_TOKEN_TTL_SECONDS: '29' })).toThrow();
    expect(() => loadEnv({ ...base, CALL_TOKEN_TTL_SECONDS: '601' })).toThrow();
  });

  it('LIVEKIT_PUBLIC_URL: opcional; quando existe é ws ou wss; senão vale o LIVEKIT_URL', () => {
    expect(loadEnv(base).LIVEKIT_PUBLIC_URL).toBeUndefined();
    expect(loadEnv({ ...base, LIVEKIT_PUBLIC_URL: '' }).LIVEKIT_PUBLIC_URL).toBeUndefined();
    expect(
      loadEnv({ ...base, LIVEKIT_PUBLIC_URL: 'wss://live.exemplo.com' }).LIVEKIT_PUBLIC_URL,
    ).toBe('wss://live.exemplo.com');
    expect(() => loadEnv({ ...base, LIVEKIT_PUBLIC_URL: 'http://live.exemplo.com' })).toThrow();
  });

  it('ATTACHMENT_ORPHAN_HOURS: 24 por padrão; nunca menos de 2 h (um upload pode levar 1 h)', () => {
    expect(loadEnv(base).ATTACHMENT_ORPHAN_HOURS).toBe(24);
    expect(loadEnv({ ...base, ATTACHMENT_ORPHAN_HOURS: '48' }).ATTACHMENT_ORPHAN_HOURS).toBe(48);
    expect(() => loadEnv({ ...base, ATTACHMENT_ORPHAN_HOURS: '1' })).toThrow();
    expect(() => loadEnv({ ...base, ATTACHMENT_ORPHAN_HOURS: '1000' })).toThrow();
  });
});
