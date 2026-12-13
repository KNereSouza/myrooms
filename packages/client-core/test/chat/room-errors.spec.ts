import { describe, expect, it } from 'vitest';
import {
  roomErrorMessage,
  sendErrorMessage,
  storageErrorMessage,
} from '../../src/chat/room-errors';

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

describe('storageErrorMessage', () => {
  it.each([
    ['upload', 'NOT_FRIENDS', 403, /amigos/],
    ['upload', 'NOT_FOUND', 404, /sala/],
    ['download', 'NOT_FOUND', 404, /não está mais disponível/],
    ['upload', 'RATE_LIMITED', 429, /espere/],
    ['download', undefined, 429, /espere/],
    ['upload', undefined, 401, /sessão/],
    ['upload', undefined, null, /enviar o arquivo/],
    ['download', undefined, 500, /baixar/],
  ] as const)('%s %s (%s)', (kind, code, status, expected) => {
    expect(storageErrorMessage({ status, ...(code ? { code } : {}) }, kind)).toMatch(expected);
  });
});

describe('sendErrorMessage de anexo', () => {
  it('INVALID_ATTACHMENT: o arquivo não chegou', () => {
    expect(sendErrorMessage('INVALID_ATTACHMENT')).toMatch(/arquivo/);
  });
});
