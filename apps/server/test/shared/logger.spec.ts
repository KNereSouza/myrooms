import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger } from '../../src/shared/logger';

/** Captura o que o logger escreveria (uma linha JSON por registro). */
function capture(level: 'info' | 'silent' = 'info') {
  const lines: string[] = [];
  const sink = new Writable({
    write(chunk: Buffer, _encoding, done) {
      lines.push(chunk.toString('utf8'));
      done();
    },
  });
  return { logger: createLogger({ LOG_LEVEL: level, NODE_ENV: 'test' }, sink), lines };
}

describe('createLogger', () => {
  it('redige cabeçalhos de autenticação da requisição', () => {
    const { logger, lines } = capture();
    logger.info({
      req: { headers: { authorization: 'Bearer SEGREDO', cookie: 'sessao=SEGREDO' } },
    });

    const out = lines.join('');
    expect(out).not.toContain('SEGREDO');
    expect(out).toContain('[redacted]');
  });

  it.each([
    ['ciphertext num nível', { message: { ciphertext: 'SEGREDO' } }],
    ['ciphertext em dois níveis', { body: { message: { ciphertext: 'SEGREDO' } } }],
    ['senha num nível', { user: { password: 'SEGREDO' } }],
    ['senha em dois níveis', { body: { user: { password: 'SEGREDO' } } }],
    ['cofre E2EE (chave privada cifrada)', { user: { encryptedPrivateKey: 'SEGREDO' } }],
    ['cofre E2EE em dois níveis', { body: { user: { encryptedPrivateKey: 'SEGREDO' } } }],
    ['salt do cofre', { user: { keySalt: 'SEGREDO' } }],
  ])('redige %s', (_nome, payload) => {
    const { logger, lines } = capture();
    logger.info(payload);

    expect(lines.join('')).not.toContain('SEGREDO');
  });

  it('mantém os campos comuns legíveis', () => {
    const { logger, lines } = capture();
    logger.info({ route: '/health', status: 200 }, 'ok');

    const out = lines.join('');
    expect(out).toContain('/health');
    expect(out).toContain('"ok"');
  });

  it('respeita o nível: silent não escreve nada', () => {
    const { logger, lines } = capture('silent');
    logger.error('qualquer coisa');

    expect(lines).toHaveLength(0);
  });
});
