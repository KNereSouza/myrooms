import {
  type AttachmentRef,
  type DownloadResult,
  downloadAttachment,
  type StorageApi,
} from './attachments';
import type { ChatContext } from './chat-context';
import { NO_ATTACHMENT } from './chat-text';
import type { AttachmentTransfer } from './chat-types';

/** O download de anexos: baixa, decifra e acompanha o estado do cartão. */
export function createDownloads(ctx: ChatContext) {
  const { files, downloading, patchView } = ctx;

  /** Muda o estado do download do cartão (e limpa o erro anterior). */
  const setTransfer = (roomId: string, id: string, transfer: AttachmentTransfer, error?: string) =>
    patchView(roomId, (v) => ({
      messages: v.messages.map((m) => {
        if (m.id !== id || !m.attachment) {
          return m;
        }
        const { error: _cleared, ...rest } = m.attachment;
        return { ...m, attachment: error ? { ...rest, transfer, error } : { ...rest, transfer } };
      }),
    }));

  /** Baixa e decifra; se o cofre trancar no meio, descarta o resultado (nada de bytes depois do `lock`). */
  const runDownload = async (
    messageId: string,
    ref: AttachmentRef,
    storage: StorageApi,
  ): Promise<DownloadResult> => {
    downloading.add(messageId);
    setTransfer(ref.roomId, messageId, 'downloading');
    const result = await downloadAttachment(storage, ref);
    downloading.delete(messageId);
    if (files.get(messageId) !== ref) {
      return { ok: false, error: NO_ATTACHMENT };
    }
    setTransfer(
      ref.roomId,
      messageId,
      result.ok ? 'ready' : 'failed',
      result.ok ? undefined : result.error,
    );
    return result;
  };

  return { runDownload };
}
