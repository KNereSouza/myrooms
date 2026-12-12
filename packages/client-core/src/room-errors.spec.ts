import { describe, expect, it } from 'vitest';
import { roomErrorMessage, sendErrorMessage } from './room-errors';

describe('roomErrorMessage', () => {
  it.each([
    ['NOT_FRIENDS', 403, /amigos/],
    ['MEMBER_KEYS_NOT_SET', 409, /frase-senha/],
    ['RATE_LIMITED', 429, /espere/],
    ['VALIDATION_ERROR', 400, /confira/],
    ['INVALID_MEMBERS', 400, /confira/],
    ['NOT_FOUND', 404, /não existe/],
    ['NOT_OWNER', 403, /criou/],
    ['KEY_VERSION_CONFLICT', 409, /mudou/],
  ])('%s', (code, status, expected) => {
    expect(roomErrorMessage({ status, code })).toMatch(expected);
  });

  it('sem código: 429, sessão expirada e o genérico', () => {
    expect(roomErrorMessage({ status: 429 })).toMatch(/espere/);
    expect(roomErrorMessage({ status: 401 })).toMatch(/sessão/);
    expect(roomErrorMessage({ status: null })).toMatch(/tente de novo/);
  });
});

describe('sendErrorMessage', () => {
  it.each([
    ['NOT_FRIENDS', /amigos/],
    ['RATE_LIMITED', /espere/],
    ['NOT_FOUND', /sala/],
    ['OUTRO', /não foi possível/],
  ])('%s', (code, expected) => {
    expect(sendErrorMessage(code)).toMatch(expected);
  });
});
