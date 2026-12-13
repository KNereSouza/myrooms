import { describe, expect, it } from 'vitest';
import {
  ATTACHMENT_META_MAX_CHARS,
  messagesPageSchema,
  messagesQuerySchema,
  sendMessageInputSchema,
} from '../src/messages';

const ID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const ROOM = '3b241101-e2bb-4255-8caf-4136c566a962';
/** 12 bytes em Base64. */
const IV = 'AAAAAAAAAAAAAAAA';
const valid = { id: ID, roomId: ROOM, keyVersion: 1, ciphertext: 'AAAA', iv: IV };

describe('sendMessageInputSchema', () => {
  it('aceita id do cliente, sala, versão, ciphertext e IV de 12 bytes', () => {
    expect(sendMessageInputSchema.safeParse(valid).success).toBe(true);
  });

  it.each([
    ['sem id', { ...valid, id: undefined }],
    ['id que não é uuid', { ...valid, id: 'x' }],
    ['sem keyVersion', { ...valid, keyVersion: undefined }],
    ['keyVersion zero', { ...valid, keyVersion: 0 }],
    ['ciphertext que não é Base64', { ...valid, ciphertext: '***' }],
    ['ciphertext vazio', { ...valid, ciphertext: '' }],
    ['ciphertext acima de 16 KB', { ...valid, ciphertext: 'A'.repeat(16_384 + 4) }],
    ['IV curto', { ...valid, iv: 'AAAA' }],
    ['IV longo', { ...valid, iv: 'A'.repeat(24) }],
  ])('recusa: %s', (_name, input) => {
    expect(sendMessageInputSchema.safeParse(input).success).toBe(false);
  });

  it('o limite de 16 KB vale no tamanho exato', () => {
    expect(
      sendMessageInputSchema.safeParse({ ...valid, ciphertext: 'A'.repeat(16_384) }).success,
    ).toBe(true);
  });
});

describe('sendMessageInputSchema com anexo', () => {
  const File = '11111111-2222-4333-8444-555555555555';
  const attachment = {
    attachmentKey: `rooms/${ROOM}/${File}`,
    attachmentMetaEncrypted: 'AAAA',
  };

  it('aceita os dois campos juntos', () => {
    expect(sendMessageInputSchema.parse({ ...valid, ...attachment })).toMatchObject(attachment);
  });

  it('sem anexo continua valendo, e os campos não aparecem', () => {
    expect(sendMessageInputSchema.parse(valid)).not.toHaveProperty('attachmentKey');
  });

  it.each([
    ['só a chave', { attachmentKey: attachment.attachmentKey }],
    ['só os metadados', { attachmentMetaEncrypted: 'AAAA' }],
    ['chave fora do formato', { ...attachment, attachmentKey: 'rooms/x/y' }],
    ['chave sem o prefixo rooms/', { ...attachment, attachmentKey: `${ROOM}/${File}` }],
    ['metadados que não são Base64', { ...attachment, attachmentMetaEncrypted: '***' }],
    ['metadados vazios', { ...attachment, attachmentMetaEncrypted: '' }],
    [
      'metadados acima de 2 KB',
      { ...attachment, attachmentMetaEncrypted: 'A'.repeat(ATTACHMENT_META_MAX_CHARS + 4) },
    ],
    ['chave nula', { attachmentKey: null, attachmentMetaEncrypted: 'AAAA' }],
  ])('recusa: %s', (_name, extra) => {
    expect(sendMessageInputSchema.safeParse({ ...valid, ...extra }).success).toBe(false);
  });

  it('o limite dos metadados vale no tamanho exato (2.048)', () => {
    expect(ATTACHMENT_META_MAX_CHARS).toBe(2048);
    expect(
      sendMessageInputSchema.safeParse({
        ...valid,
        ...attachment,
        attachmentMetaEncrypted: 'A'.repeat(2048),
      }).success,
    ).toBe(true);
  });
});

describe('messagesQuerySchema', () => {
  it('padrão de 50 e o cursor é um id de mensagem', () => {
    expect(messagesQuerySchema.parse({})).toEqual({ limit: 50 });
    expect(messagesQuerySchema.parse({ before: ID, limit: '20' })).toEqual({
      before: ID,
      limit: 20,
    });
  });

  it.each([{ limit: '0' }, { limit: '101' }, { limit: 'x' }, { before: 'não-é-uuid' }])(
    'recusa %j',
    (query) => {
      expect(messagesQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});

describe('messagesPageSchema', () => {
  it('mensagens e o cursor da próxima página (ou nulo na última)', () => {
    const message = {
      id: ID,
      roomId: ROOM,
      senderId: 'a',
      keyVersion: 1,
      ciphertext: 'AAAA',
      iv: IV,
      attachmentKey: null,
      attachmentMetaEncrypted: null,
      createdAt: '2026-12-06T10:00:00Z',
    };
    expect(messagesPageSchema.safeParse({ messages: [message], nextBefore: ID }).success).toBe(
      true,
    );
    expect(messagesPageSchema.safeParse({ messages: [], nextBefore: null }).success).toBe(true);
    expect(messagesPageSchema.safeParse({ messages: [] }).success).toBe(false);
  });
});
