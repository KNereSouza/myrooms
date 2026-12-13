import { describe, expect, it } from 'vitest';
import { keysErrorMessage, signInErrorMessage, unlockErrorMessage } from '../src/auth-messages';

describe('auth-messages', () => {
  it('traduz bloqueio da allowlist e limites', () => {
    expect(signInErrorMessage('unable_to_create_user')).toMatch(/não foi convidado/);
    expect(signInErrorMessage('EMAIL_NOT_ALLOWED')).toMatch(/não foi convidado/);
    expect(signInErrorMessage('TOO_MANY_REQUESTS')).toMatch(/muitas tentativas/);
  });

  it('mostra o código em erros desconhecidos', () => {
    expect(signInErrorMessage('state_mismatch')).toBe('não foi possível entrar (state_mismatch).');
  });

  it('mensagens de chaves por status', () => {
    expect(keysErrorMessage(409)).toMatch(/já tem chaves/);
    expect(keysErrorMessage(401)).toMatch(/sessão expirou/);
    expect(keysErrorMessage(null)).toMatch(/tente de novo/);
  });
});

describe('unlockErrorMessage', () => {
  it('distingue frase errada, sessão e rede', () => {
    expect(unlockErrorMessage('wrong-passphrase')).toBe('frase-senha incorreta.');
    expect(unlockErrorMessage(401)).toMatch(/sessão expirou/);
    expect(unlockErrorMessage(null)).toMatch(/cofre/);
  });
});
