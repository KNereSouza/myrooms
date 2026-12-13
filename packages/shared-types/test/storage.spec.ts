import { describe, expect, it } from 'vitest';
import {
  ATTACHMENT_BLOB_OVERHEAD_BYTES,
  MAX_ATTACHMENT_BYTES,
  presignedUrlSchema,
  presignInputSchema,
} from '../src/storage';

const ROOM = '3b241101-e2bb-4255-8caf-4136c566a962';
const FILE = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const KEY = `rooms/${ROOM}/${FILE}`;

describe('MAX_ATTACHMENT_BYTES', () => {
  it('100 MiB, como o Signal (spec anexos F6)', () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(100 * 1024 * 1024);
  });
});

describe('presignInputSchema', () => {
  it('put: sala e tamanho do blob já cifrado', () => {
    expect(presignInputSchema.parse({ op: 'put', roomId: ROOM, size: 1024 })).toEqual({
      op: 'put',
      roomId: ROOM,
      size: 1024,
    });
  });

  it('get: sala e a chave opaca do objeto', () => {
    expect(presignInputSchema.parse({ op: 'get', roomId: ROOM, key: KEY })).toEqual({
      op: 'get',
      roomId: ROOM,
      key: KEY,
    });
  });

  it('o blob de um arquivo de exatamente 100 MiB cabe (iv 12 + tag 16 a mais)', () => {
    expect(ATTACHMENT_BLOB_OVERHEAD_BYTES).toBe(28);
    const max = MAX_ATTACHMENT_BYTES + ATTACHMENT_BLOB_OVERHEAD_BYTES;

    expect(presignInputSchema.safeParse({ op: 'put', roomId: ROOM, size: max }).success).toBe(true);
    expect(presignInputSchema.safeParse({ op: 'put', roomId: ROOM, size: max + 1 }).success).toBe(
      false,
    );
  });

  it.each([
    ['op desconhecido', { op: 'delete', roomId: ROOM, key: KEY }],
    ['sem op', { roomId: ROOM, size: 10 }],
    ['put sem size', { op: 'put', roomId: ROOM }],
    ['size zero', { op: 'put', roomId: ROOM, size: 0 }],
    ['size negativo', { op: 'put', roomId: ROOM, size: -1 }],
    ['size fracionário', { op: 'put', roomId: ROOM, size: 1.5 }],
    ['size em texto', { op: 'put', roomId: ROOM, size: '10' }],
    ['roomId mal formado', { op: 'put', roomId: 'x', size: 10 }],
    ['get sem key', { op: 'get', roomId: ROOM }],
    ['key fora do formato rooms/<sala>/<uuid>', { op: 'get', roomId: ROOM, key: 'rooms/x/y' }],
    ['key sem o prefixo rooms/', { op: 'get', roomId: ROOM, key: `${ROOM}/${FILE}` }],
    ['key com caminho a mais', { op: 'get', roomId: ROOM, key: `${KEY}/../x` }],
    ['campo a mais no put', { op: 'put', roomId: ROOM, size: 10, key: KEY }],
    ['campo a mais no get', { op: 'get', roomId: ROOM, key: KEY, size: 10 }],
  ])('recusa: %s', (_name, input) => {
    expect(presignInputSchema.safeParse(input).success).toBe(false);
  });
});

describe('presignedUrlSchema', () => {
  const valid = {
    url: 'http://localhost:8333/b/k?X-Amz-Signature=x',
    key: KEY,
    expiresAt: '2026-12-12T18:00:00.000Z',
    headers: { 'content-type': 'application/octet-stream' },
  };

  it('url, chave, validade e os cabeçalhos que o PUT precisa mandar', () => {
    expect(presignedUrlSchema.parse(valid)).toEqual(valid);
  });

  it('o GET não precisa de cabeçalhos: vêm vazios', () => {
    expect(presignedUrlSchema.parse({ ...valid, headers: {} }).headers).toEqual({});
  });

  it.each([
    ['sem headers', { ...valid, headers: undefined }],
    ['url inválida', { ...valid, url: 'não-é-url' }],
    ['header que não é texto', { ...valid, headers: { a: 1 } }],
    ['validade sem fuso', { ...valid, expiresAt: '2026-12-12T18:00:00' }],
  ])('recusa: %s', (_name, input) => {
    expect(presignedUrlSchema.safeParse(input).success).toBe(false);
  });
});
