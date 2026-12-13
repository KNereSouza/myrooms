import type { EncryptedMessage, SendMessageInput } from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { createMessagesService } from '../../../src/features/messages/messages-service';
import type { MessagesStore } from '../../../src/features/messages/messages-store';
import type { Kv } from '../../../src/shared/kv/index';

/**
 * Ramo de corrida do envio com anexo: o `insert` perde para outro envio que gravou o mesmo `id`
 * ou a mesma chave de anexo no meio. Por integração o segundo envio já cai antes, no registro de
 * chaves emitidas, então o ramo só se alcança aqui, com o store falso.
 */
const ROOM = '3b241101-e2bb-4255-8caf-4136c566a962';
const input: SendMessageInput = {
  id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
  roomId: ROOM,
  keyVersion: 1,
  ciphertext: 'AAAA',
  iv: 'AAAAAAAAAAAAAAAA',
  attachmentKey: `rooms/${ROOM}/11111111-2222-4333-8444-555555555555`,
  attachmentMetaEncrypted: 'AAAA',
};

function setup(existingAfterLoss: EncryptedMessage | null) {
  const findById = vi
    .fn<MessagesStore['findById']>()
    .mockResolvedValueOnce(null) // antes de gravar: ninguém com esse id
    .mockResolvedValueOnce(existingAfterLoss); // depois de perder a corrida
  const store: MessagesStore = {
    findById,
    insert: vi.fn<MessagesStore['insert']>().mockResolvedValue(null),
    page: vi.fn<MessagesStore['page']>(),
    firstKeyVersion: vi.fn<MessagesStore['firstKeyVersion']>(),
    attachmentKeyVersion: vi.fn<MessagesStore['attachmentKeyVersion']>(),
    usedAttachmentKeys: vi.fn<MessagesStore['usedAttachmentKeys']>(),
  };
  const consume = vi.fn(() => Promise.resolve());
  const kv = {
    set: vi.fn(() => Promise.resolve('OK')),
    incr: vi.fn(() => Promise.resolve(1)),
  } as unknown as Kv;
  const service = createMessagesService({
    store,
    kv,
    rooms: {
      roomFor: () => Promise.resolve({ room: { type: 'group', keyVersion: 1 }, memberIds: ['u1'] }),
    },
    friendIds: () => Promise.resolve([]),
    notify: vi.fn(),
    attachments: {
      lookup: () => Promise.resolve({ userId: 'u1', roomId: ROOM, size: 10 }),
      consume,
      objectSize: () => Promise.resolve(10),
    },
  });
  return { service, consume };
}

describe('envio que perde a corrida do insert', () => {
  it('a chave do anexo foi gravada por outro envio: INVALID_ATTACHMENT, sem consumir a chave', async () => {
    const { service, consume } = setup(null);

    const result = await service.send('u1', input);

    expect(result).toMatchObject({ type: 'error', code: 'INVALID_ATTACHMENT' });
    expect(consume).not.toHaveBeenCalled();
  });

  it('o mesmo id foi gravado por outro envio: INVALID_MESSAGE', async () => {
    const { service } = setup({} as EncryptedMessage);

    const result = await service.send('u1', input);

    expect(result).toMatchObject({ type: 'error', code: 'INVALID_MESSAGE' });
  });
});
