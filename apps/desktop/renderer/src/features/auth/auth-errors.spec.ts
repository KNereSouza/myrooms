import { describe, expect, it } from 'vitest';
import { KeysApiError } from '../../shared/api/keys-api';
import { keysErrorMessage, signInErrorMessage } from './auth-errors';

describe('auth-errors', () => {
  it('traduz bloqueio da allowlist', () => {
    expect(signInErrorMessage('unable_to_create_user')).toMatch(/não foi convidado/);
    expect(signInErrorMessage('EMAIL_NOT_ALLOWED')).toMatch(/não foi convidado/);
  });

  it('mostra o código em erros desconhecidos', () => {
    expect(signInErrorMessage('state_mismatch')).toBe('não foi possível entrar (state_mismatch).');
  });

  it('explica quando o endpoint de chaves ainda não existe', () => {
    expect(keysErrorMessage(new KeysApiError(404))).toMatch(/feature users/);
    expect(keysErrorMessage(new Error('x'))).toMatch(/tente de novo/);
  });
});
