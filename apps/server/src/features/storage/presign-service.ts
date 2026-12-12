import { type PresignedUrl, presignInputSchema } from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import type { Kv } from '../../shared/kv/index';
import type { StorageService } from './storage-service';

/** Quanto tempo o Valkey lembra quem pediu uma chave de envio (o anexo precisa ser enviado antes). */
export const UPLOAD_TTL_SECONDS = 3600;
export const uploadKey = (objectKey: string) => `upload:${objectKey}`;

export interface PresignServiceDeps {
  storage: Pick<StorageService, 'buildObjectKey' | 'presignPut' | 'presignGet'>;
  /** Quem é membro de qual sala (a regra vive em `rooms`). */
  rooms: {
    roomFor(
      roomId: string,
      userId: string,
    ): Promise<{ room: { type: 'dm' | 'group' }; memberIds: string[] } | null>;
  };
  /** O que o histórico de mensagens sabe sobre anexos (a regra vive em `messages`). */
  attachments: {
    firstKeyVersion(roomId: string, userId: string): Promise<number>;
    attachmentKeyVersion(roomId: string, attachmentKey: string): Promise<number | null>;
  };
  /** Ids dos amigos aceitos: uma DM só aceita envios enquanto a amizade existir. */
  friendIds: (userId: string) => Promise<string[]>;
  kv: Kv;
}

/** Um 404 só, para sala que não existe, quem não é membro e anexo que não vale: não revela nada. */
const notFound = () => new HttpError(404, 'NOT_FOUND', 'não encontrado');

/**
 * URLs assinadas de anexos (spec `anexos.md`, itens 1 a 13). O servidor só autoriza e assina:
 * os bytes (cifrados no aparelho) vão direto do cliente para o bucket.
 */
export function createPresignService(deps: PresignServiceDeps) {
  const { storage, rooms, attachments, friendIds, kv } = deps;

  const dmStillFriends = async (userId: string, memberIds: string[]) => {
    const other = memberIds.find((id) => id !== userId);
    return other !== undefined && (await friendIds(userId)).includes(other);
  };

  const forPut = async (userId: string, roomId: string, size: number): Promise<PresignedUrl> => {
    const found = await rooms.roomFor(roomId, userId);
    if (!found) {
      throw notFound();
    }
    if (found.room.type === 'dm' && !(await dmStillFriends(userId, found.memberIds))) {
      throw new HttpError(403, 'NOT_FRIENDS', 'vocês não são mais amigos');
    }
    const key = storage.buildObjectKey(roomId);
    const url = await storage.presignPut(key, size);
    await kv.set(
      uploadKey(key),
      JSON.stringify({ userId, roomId, size }),
      'EX',
      UPLOAD_TTL_SECONDS,
    );
    return url;
  };

  const forGet = async (userId: string, roomId: string, key: string): Promise<PresignedUrl> => {
    if (!key.startsWith(`rooms/${roomId}/`) || !(await rooms.roomFor(roomId, userId))) {
      throw notFound();
    }
    // Só o anexo de uma mensagem que a pessoa pode ler (membro, versão de quando entrou em diante).
    const version = await attachments.attachmentKeyVersion(roomId, key);
    if (version === null || version < (await attachments.firstKeyVersion(roomId, userId))) {
      throw notFound();
    }
    return storage.presignGet(key);
  };

  return {
    presign(userId: string, rawInput: unknown): Promise<PresignedUrl> {
      const input = presignInputSchema.safeParse(rawInput);
      if (!input.success) {
        return Promise.reject(
          new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', input.error.issues),
        );
      }
      const { data } = input;
      return data.op === 'put'
        ? forPut(userId, data.roomId, data.size)
        : forGet(userId, data.roomId, data.key);
    },
  };
}

export type PresignService = ReturnType<typeof createPresignService>;
