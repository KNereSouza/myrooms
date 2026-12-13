import type { EncryptedMessage } from '@myrooms/shared-types';
import type { ChatContext } from './chat-context';
import type { RoomCrypto } from './chat-crypto';

import { forgetRoom, sortRooms, upsert } from './chat-helpers';
import { PAGE_SIZE, TYPING_SHOW_MS } from './chat-text';

/** O que chega: mensagens novas, digitação, sala removida e o histórico (a primeira página e a reconexão). */
export function createReceiving(ctx: ChatContext, room: RoomCrypto) {
  const { deps, api, get, set, keyring, typingTimers, pending, outbox, files, patchView } = ctx;

  const bumpRoom = (roomId: string, message: EncryptedMessage, mine: boolean) =>
    set((s) => ({
      rooms: sortRooms(
        s.rooms.map((r) =>
          r.id === roomId
            ? {
                ...r,
                lastMessageAt: message.createdAt,
                unreadCount: mine ? r.unreadCount : Math.min(99, r.unreadCount + 1),
              }
            : r,
        ),
      ),
    }));

  const onMessage = async (message: EncryptedMessage) => {
    const self = deps.self();
    const mine = message.senderId === self?.id;
    ctx.unacked = ctx.unacked.filter((u) => u !== message.id);
    pending.delete(message.id);
    outbox.delete(message.id);
    const view = get().views[message.roomId];
    if (!get().rooms.some((r) => r.id === message.roomId)) {
      await get().loadRooms();
    }
    const shown =
      message.roomId === get().activeRoomId || view?.messages.some((m) => m.id === message.id);
    if (view && shown) {
      const decoded = await room.decrypt(message);
      patchView(message.roomId, (v) => ({
        messages: upsert(v.messages, [decoded]),
        typing: v.typing.filter((u) => u !== message.senderId),
      }));
      if (!mine && message.roomId === get().activeRoomId) {
        void api.markRead(message.roomId);
      }
      return;
    }
    bumpRoom(message.roomId, message, mine);
  };

  const showTyping = (roomId: string, userId: string) => {
    const timerKey = `${roomId}:${userId}`;
    clearTimeout(typingTimers.get(timerKey));
    patchView(roomId, (v) => ({
      typing: v.typing.includes(userId) ? v.typing : [...v.typing, userId],
    }));
    typingTimers.set(
      timerKey,
      setTimeout(() => {
        typingTimers.delete(timerKey);
        patchView(roomId, (v) => ({ typing: v.typing.filter((u) => u !== userId) }));
      }, TYPING_SHOW_MS),
    );
  };

  const dropRoom = (roomId: string) => {
    for (const id of [...keyring.keys()].filter((k) => k.startsWith(`${roomId}:`))) {
      keyring.delete(id);
    }
    forgetRoom(files, roomId);
    forgetRoom(outbox, roomId);
    set((s) => {
      const { [roomId]: _gone, ...views } = s.views;
      return {
        rooms: s.rooms.filter((r) => r.id !== roomId),
        views,
        activeRoomId: s.activeRoomId === roomId ? null : s.activeRoomId,
      };
    });
  };

  /** Primeira página do histórico, decifrada, juntada ao que a tela já tem. */
  const syncHistory = async (roomId: string, resetCursor: boolean) => {
    const result = await api.history(roomId, { limit: PAGE_SIZE });
    if (!result.ok || !result.data) {
      return;
    }
    const decoded = await Promise.all(result.data.messages.map(room.decrypt));
    const nextBefore = result.data.nextBefore;
    patchView(roomId, (v) => ({
      messages: upsert(v.messages, decoded),
      ...(resetCursor ? { nextBefore } : {}),
    }));
  };

  /** Reconectou: a lista e a sala aberta podem ter perdido eventos; busca de novo. */
  const resync = () => {
    void get().loadRooms();
    const active = get().activeRoomId;
    if (active && get().views[active]?.load === 'ready') {
      void syncHistory(active, false);
    }
  };

  return { onMessage, showTyping, dropRoom, syncHistory, resync };
}
