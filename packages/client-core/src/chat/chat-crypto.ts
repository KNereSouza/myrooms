import { decryptAttachmentMeta, decryptMessage, openRoomKey } from '@myrooms/crypto-core';
import type { EncryptedMessage, RoomDetail } from '@myrooms/shared-types';
import type { ChatContext } from './chat-context';
import { keyId } from './chat-helpers';
import { UNREADABLE_ATTACHMENT, UNREADABLE_TEXT } from './chat-text';
import type { ChatAttachment, ChatMessage } from './chat-types';

/** A cifra do chat: abre os envelopes das salas e decifra mensagens e cartões de anexo. */
export type RoomCrypto = ReturnType<typeof createRoomCrypto>;

export function createRoomCrypto(ctx: ChatContext) {
  const { deps, api, get, keyring, files, patchView } = ctx;

  /** O cartão de uma mensagem com anexo (a FileKey fica em `files`); `null` se não tem anexo. */
  const describeAttachment = async (
    m: EncryptedMessage,
    key: CryptoKey | undefined,
  ): Promise<ChatAttachment | null> => {
    files.delete(m.id);
    if (!m.attachmentKey) {
      return null;
    }
    try {
      if (!key || !m.attachmentMetaEncrypted) {
        throw new Error('sem chave');
      }
      const { name, mime, size, fileKey } = await decryptAttachmentMeta(
        key,
        {
          roomId: m.roomId,
          keyVersion: m.keyVersion,
          senderId: m.senderId,
          attachmentKey: m.attachmentKey,
        },
        m.attachmentMetaEncrypted,
      );
      files.set(m.id, {
        roomId: m.roomId,
        attachmentKey: m.attachmentKey,
        fileKey,
        name,
        mime,
        size,
      });
      return { name, mime, size, unreadable: false, transfer: 'idle' };
    } catch {
      return UNREADABLE_ATTACHMENT;
    }
  };

  const decrypt = async (m: EncryptedMessage): Promise<ChatMessage> => {
    const key = keyring.get(keyId(m.roomId, m.keyVersion));
    const attachment = await describeAttachment(m, key);
    const base = {
      id: m.id,
      roomId: m.roomId,
      senderId: m.senderId,
      createdAt: m.createdAt,
      keyVersion: m.keyVersion,
      status: 'sent' as const,
      ...(attachment ? { attachment } : {}),
    };
    try {
      if (!key) {
        throw new Error('sem chave');
      }
      const text = await decryptMessage(
        key,
        { roomId: m.roomId, keyVersion: m.keyVersion, senderId: m.senderId },
        { iv: m.iv, ciphertext: m.ciphertext },
      );
      return { ...base, text, unreadable: false };
    } catch {
      return { ...base, text: UNREADABLE_TEXT, unreadable: true };
    }
  };

  /** Abre os envelopes da sala com a chave privada; o que não abre fica de fora. */
  const applyDetail = async (roomId: string, detail: RoomDetail) => {
    const self = deps.self();
    for (const k of detail.keys) {
      try {
        if (self) {
          keyring.set(
            keyId(roomId, k.keyVersion),
            await openRoomKey(k.encryptedRoomKey, self.privateKey),
          );
        }
      } catch {
        // Envelope adulterado ou de outra pessoa: essa versão fica ilegível.
      }
    }
    const load = keyring.has(keyId(roomId, detail.keyVersion)) ? 'ready' : 'unreadable';
    patchView(roomId, { detail, load, error: null });
  };

  /** Busca a sala de novo (membros e chaves). `true` se ficou pronta para uso. */
  const refreshRoom = async (roomId: string): Promise<boolean> => {
    const result = await api.open(roomId);
    if (!result.ok || !result.data) {
      return false;
    }
    await applyDetail(roomId, result.data);
    return get().views[roomId]?.load === 'ready';
  };

  return { decrypt, applyDetail, refreshRoom };
}
