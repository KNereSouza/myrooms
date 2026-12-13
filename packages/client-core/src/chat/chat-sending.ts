import { encryptMessage } from '@myrooms/crypto-core';
import { type StorageApi, uploadAttachment } from './attachments';
import type { ChatContext } from './chat-context';
import type { RoomCrypto } from './chat-crypto';
import { attachmentFields, keyId, type Pending, upsert } from './chat-helpers';
import { NOT_OPEN, OFFLINE } from './chat-text';
import type { OutgoingFile } from './chat-types';
import { sendErrorMessage, storageErrorMessage } from './room-errors';

/** O envio: põe a mensagem na tela, sobe o arquivo (se houver), cifra e manda; trata erro e reenvio. */
export function createSending(ctx: ChatContext, room: RoomCrypto) {
  const { deps, get, keyring, pending, outbox, newId, patchView, patchMessage } = ctx;

  const fail = (id: string, error: string) => {
    const p = pending.get(id);
    pending.delete(id);
    ctx.unacked = ctx.unacked.filter((u) => u !== id);
    if (p) {
      patchMessage(p.roomId, id, { status: 'failed', error });
    }
  };

  const transmit = async (id: string): Promise<void> => {
    const p = pending.get(id);
    const self = deps.self();
    const detail = p ? get().views[p.roomId]?.detail : null;
    const key = p && detail ? keyring.get(keyId(p.roomId, detail.keyVersion)) : undefined;
    if (!p || !self || !detail || !key) {
      fail(id, NOT_OPEN);
      return;
    }
    const context = { roomId: p.roomId, keyVersion: detail.keyVersion, senderId: self.id };
    const payload = await encryptMessage(key, context, p.text);
    const attachment = await attachmentFields(key, context, p);
    // Entra na fila **antes** de enviar: com o socket atrás de um IPC, o ack pode chegar antes da
    // resposta do envio, e a fila precisa já ter o id para o ack tirá-lo.
    ctx.unacked.push(id);
    const sent = await deps.send({
      type: 'message.send',
      id,
      roomId: p.roomId,
      keyVersion: detail.keyVersion,
      ciphertext: payload.ciphertext,
      iv: payload.iv,
      ...attachment,
    });
    if (!sent) {
      fail(id, OFFLINE);
    }
  };

  /**
   * Envio com arquivo: sobe o blob (URL nova, FileKey nova) e só então manda a mensagem. Se a
   * conexão cair, a sala sair ou o cofre trancar no meio, o envio deixa de existir e nada segue.
   */
  const sendWithFile = async (id: string, p: Pending, file: OutgoingFile, storage: StorageApi) => {
    const result = await uploadAttachment(storage, p.roomId, file.bytes);
    if (pending.get(id) !== p) {
      return;
    }
    if (!result.ok) {
      fail(id, result.error);
      return;
    }
    p.upload = result.upload;
    try {
      await transmit(id);
    } catch {
      fail(id, storageErrorMessage({ status: null }, 'upload'));
    }
  };

  const dispatch = async (id: string) => {
    const p = pending.get(id);
    if (p?.file && deps.storage) {
      await sendWithFile(id, p, p.file, deps.storage);
    } else {
      await transmit(id);
    }
  };

  /** STALE_KEY_VERSION: busca as chaves de novo e reenvia **uma** vez. `true` se reenviou. */
  const resendAfterStale = async (id: string, p: { roomId: string; retried: boolean }) => {
    if (p.retried) {
      return false;
    }
    p.retried = true;
    if (!(await room.refreshRoom(p.roomId))) {
      return false;
    }
    await transmit(id);
    return true;
  };

  /** O servidor respondeu `error` a um envio: vale para o envio mais antigo ainda sem resposta. */
  const handleSendError = async (code: string) => {
    const id = ctx.unacked.shift();
    const p = id ? pending.get(id) : undefined;
    if (!id || !p) {
      return;
    }
    if (code === 'STALE_KEY_VERSION' && (await resendAfterStale(id, p))) {
      return;
    }
    fail(id, sendErrorMessage(code));
  };

  /** Põe a mensagem (com ou sem arquivo) na tela como "enviando" e a despacha. */
  const enqueue = async (roomId: string, text: string, file?: OutgoingFile) => {
    const self = deps.self();
    const view = get().views[roomId];
    if (!self || view?.load !== 'ready' || !view.detail) {
      return NOT_OPEN;
    }
    const id = newId();
    pending.set(id, { roomId, text, retried: false, ...(file ? { file } : {}) });
    if (file) {
      outbox.set(id, { roomId, file });
    }
    patchView(roomId, (v) => ({
      messages: upsert(v.messages, [
        {
          id,
          roomId,
          senderId: self.id,
          text,
          unreadable: false,
          createdAt: new Date(Date.now()).toISOString(),
          keyVersion: view.detail?.keyVersion ?? 0,
          status: 'sending',
          ...(file
            ? {
                attachment: {
                  name: file.name,
                  mime: file.mime,
                  size: file.bytes.length,
                  unreadable: false,
                  transfer: 'idle' as const,
                },
              }
            : {}),
        },
      ]),
    }));
    await dispatch(id);
    return null;
  };

  /** A conexão caiu: o que estava em voo vira "falhou" (o `message.new` depois corrige). */
  const failInFlight = () => {
    for (const id of [...pending.keys()]) {
      fail(id, OFFLINE);
    }
  };

  return { dispatch, enqueue, handleSendError, failInFlight };
}
