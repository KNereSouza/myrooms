import { describe, expect, it } from 'vitest';
import { accountErrorMessage } from '../src/account-messages';

describe('accountErrorMessage', () => {
  it.each([
    ['CANNOT_REVOKE_CURRENT', /sair/],
    ['NOT_FOUND', /não existe mais/],
    ['VAULT_CHANGED', /outro aparelho/],
    ['KEYS_NOT_SET', /frase-senha/],
    ['INVALID_KEYS', /não foi aceita/],
    ['VALIDATION_ERROR', /não foi aceita/],
  ])('o código %s tem mensagem própria', (code, pattern) => {
    expect(accountErrorMessage({ status: 409, code })).toMatch(pattern);
  });

  it('o código vem antes do status (o mesmo 409 tem dois sentidos)', () => {
    expect(accountErrorMessage({ status: 409, code: 'VAULT_CHANGED' })).not.toBe(
      accountErrorMessage({ status: 409, code: 'CANNOT_REVOKE_CURRENT' }),
    );
  });

  it('429: muitas tentativas', () => {
    expect(accountErrorMessage({ status: 429 })).toMatch(/espere um minuto/);
    expect(accountErrorMessage({ status: 429, code: 'RATE_LIMITED' })).toMatch(/espere um minuto/);
  });

  it('401 e 403: sessão expirada', () => {
    expect(accountErrorMessage({ status: 401 })).toMatch(/sessão expirou/);
    expect(accountErrorMessage({ status: 403 })).toMatch(/sessão expirou/);
  });

  it('sem rede (status nulo): fala em conexão', () => {
    expect(accountErrorMessage({ status: null })).toMatch(/conexão/);
  });

  it('qualquer outra coisa: mensagem genérica', () => {
    expect(accountErrorMessage({ status: 500 })).toMatch(/tente de novo/);
    expect(accountErrorMessage({ status: 418, code: 'ESTRANHO' })).toMatch(/tente de novo/);
  });
});
