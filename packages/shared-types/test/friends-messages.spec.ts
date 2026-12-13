import { describe, expect, it } from 'vitest';
import { friendErrorMessage } from '../src/friends-messages';

describe('friendErrorMessage', () => {
  it.each([
    ['USER_NOT_FOUND', 404, /ninguém com esse e-mail/],
    ['CANNOT_ADD_SELF', 400, /seu próprio e-mail/],
    ['ALREADY_REQUESTED', 409, /já enviou um pedido/],
    ['ALREADY_FRIENDS', 409, /já são amigos/],
    ['USER_BLOCKED', 409, /bloqueou essa pessoa/],
    ['RATE_LIMITED', 429, /muitos pedidos/],
    ['VALIDATION_ERROR', 400, /e-mail inválido/],
    ['NOT_PENDING', 409, /já foi respondido/],
    ['NOT_FOUND', 404, /não existe mais/],
  ])('código %s', (code, status, expected) => {
    expect(friendErrorMessage({ status, code })).toMatch(expected);
  });

  it('o código vale mais que o status (o mesmo 404 tem dois sentidos)', () => {
    expect(friendErrorMessage({ status: 404, code: 'USER_NOT_FOUND' })).not.toBe(
      friendErrorMessage({ status: 404, code: 'NOT_FOUND' }),
    );
  });

  it('sem código, cai no status', () => {
    expect(friendErrorMessage({ status: 429 })).toMatch(/muitos pedidos/);
    expect(friendErrorMessage({ status: 401 })).toMatch(/sessão expirou/);
    expect(friendErrorMessage({ status: 403 })).toMatch(/sessão expirou/);
  });

  it('rede ou desconhecido: pede para tentar de novo', () => {
    expect(friendErrorMessage({ status: null })).toMatch(/tente de novo/);
    expect(friendErrorMessage({ status: 500, code: 'INTERNAL_ERROR' })).toMatch(/tente de novo/);
  });
});
