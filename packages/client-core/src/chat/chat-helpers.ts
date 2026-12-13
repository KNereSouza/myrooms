import { encryptAttachmentMeta, importPublicKey, sealRoomKey } from '@myrooms/crypto-core';
import type { CreateRoomInput, PublicUser, RoomSummary } from '@myrooms/shared-types';
import { GROUP_MEMBERS } from '@myrooms/shared-types';
import type { UploadedAttachment } from './attachments';
import { NO_KEYS, NOT_OPEN, TOO_FEW } from './chat-text';
import type { ChatMessage, NewRoom, OutgoingFile, RoomView } from './chat-types';

/** Um envio em andamento (o arquivo e a chave do upload só existem se for com anexo). */
export interface Pending {
  roomId: string;
  text: string;
  retried: boolean;
  file?: OutgoingFile;
  upload?: UploadedAttachment;
}

export const keyId = (roomId: string, version: number) => `${roomId}:${version}`;
export const byTime = (a: ChatMessage, b: ChatMessage) =>
  a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt.localeCompare(b.createdAt);
export const sortRooms = (rooms: RoomSummary[]) =>
  [...rooms].sort((a, b) =>
    (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt),
  );

/** O corpo de `POST /api/rooms`: DM não leva nome; grupo leva. */
export function roomBody(input: NewRoom, members: CreateRoomInput['members']): CreateRoomInput {
  return input.type === 'dm'
    ? { type: 'dm', members }
    : { type: 'group', name: input.name ?? '', members };
}

/** Por que a troca de membros não pode nem começar (`null` se pode). */
export function memberChangeBlock(open: boolean, count: number, people: unknown): string | null {
  if (!open) {
    return NOT_OPEN;
  }
  if (count < GROUP_MEMBERS.min) {
    return TOO_FEW;
  }
  return people ? null : NO_KEYS;
}

/** Os campos de anexo do `message.send`: a chave do objeto e os metadados cifrados com a RoomKey. */
export async function attachmentFields(
  roomKey: CryptoKey,
  context: { roomId: string; keyVersion: number; senderId: string },
  p: Pending,
): Promise<{ attachmentKey: string; attachmentMetaEncrypted: string } | Record<string, never>> {
  if (!p.file || !p.upload) {
    return {};
  }
  const { attachmentKey, fileKey } = p.upload;
  return {
    attachmentKey,
    attachmentMetaEncrypted: await encryptAttachmentMeta(
      roomKey,
      { ...context, attachmentKey },
      { name: p.file.name, mime: p.file.mime, size: p.file.bytes.length, fileKey },
    ),
  };
}

/** Tira de um mapa (id → { roomId }) tudo o que é da sala. */
export function forgetRoom<T extends { roomId: string }>(
  map: Map<string, T>,
  roomId: string,
): void {
  for (const [id, entry] of [...map]) {
    if (entry.roomId === roomId) {
      map.delete(id);
    }
  }
}

export const freshView = (): RoomView => ({
  load: 'loading',
  error: null,
  detail: null,
  messages: [],
  nextBefore: null,
  loadingOlder: false,
  typing: [],
});

/** Junta por `id` (a mais nova versão vence) e ordena. */
export function upsert(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) {
    byId.set(m.id, m);
  }
  return [...byId.values()].sort(byTime);
}

/** Seladas para cada pessoa (inclusive quem cria): a mesma RoomKey, um envelope por chave pública. */
export const sealFor = async (
  roomKey: CryptoKey,
  people: Array<{ id: string; publicKey: string }>,
) =>
  Promise.all(
    people.map(async (p) => ({
      userId: p.id,
      encryptedRoomKey: await sealRoomKey(roomKey, await importPublicKey(p.publicKey)),
    })),
  );

export const withKeys = (members: PublicUser[]) =>
  members.every((m) => m.publicKey !== null)
    ? members.map((m) => ({ id: m.id, publicKey: m.publicKey as string }))
    : null;
