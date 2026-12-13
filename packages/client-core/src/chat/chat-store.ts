import { deriveCallKey, generateAesKey, MAX_MESSAGE_CHARS } from '@myrooms/crypto-core';
import { MAX_ATTACHMENT_BYTES } from '@myrooms/shared-types';
import type { StoreApi } from 'zustand/vanilla';
import { createStore } from 'zustand/vanilla';
import { FILE_TOO_BIG } from './attachments';
import { createChatContext } from './chat-context';
import { createRoomCrypto } from './chat-crypto';
import { createDownloads } from './chat-downloads';
import {
  freshView,
  keyId,
  memberChangeBlock,
  roomBody,
  sealFor,
  upsert,
  withKeys,
} from './chat-helpers';
import { createReceiving } from './chat-receiving';
import { createSending } from './chat-sending';
import {
  ALREADY_DOWNLOADING,
  MAX_NAME_CHARS,
  NO_ATTACHMENT,
  NO_FILES,
  NO_KEYS,
  NO_VAULT,
  NOT_OPEN,
  PAGE_SIZE,
  TOO_LONG,
  TYPING_SEND_MS,
} from './chat-text';
import type { ChatDeps, ChatState } from './chat-types';
import { roomErrorMessage } from './room-errors';

/**
 * Estado do chat (salas, mensagens, digitação) para desktop e mobile. A rede e as chaves entram por
 * `deps`; as RoomKeys vivem **só em memória** (um mapa fora do estado) e somem em `lock`. O texto
 * decifrado só existe aqui, nunca vai para disco.
 */
export function createChatStore(deps: ChatDeps): StoreApi<ChatState> {
  return createStore<ChatState>((set, get) => {
    const ctx = createChatContext(deps, set, get);
    const room = createRoomCrypto(ctx);
    const sending = createSending(ctx, room);
    const receiving = createReceiving(ctx, room);
    const downloads = createDownloads(ctx);
    const {
      api,
      keyring,
      typingTimers,
      lastTypingSent,
      pending,
      outbox,
      files,
      downloading,
      patchView,
    } = ctx;

    return {
      rooms: [],
      loaded: false,
      error: null,
      connected: false,
      activeRoomId: null,
      views: {},

      async loadRooms() {
        const result = await api.list();
        if (result.ok && result.data) {
          set({ rooms: result.data, loaded: true, error: null });
        } else if (!result.ok) {
          set({ error: roomErrorMessage(result) });
        }
      },

      async createRoom(input) {
        const self = deps.self();
        const people = withKeys(input.members);
        if (!self || !people) {
          return { error: self ? NO_KEYS : NO_VAULT };
        }
        const roomKey = await generateAesKey();
        const members = await sealFor(roomKey, [
          { id: self.id, publicKey: self.publicKey },
          ...people,
        ]);
        const result = await api.create(roomBody(input, members));
        if (!result.ok) {
          return { error: roomErrorMessage(result) };
        }
        await get().loadRooms();
        return { roomId: result.data?.id ?? '' };
      },

      async openRoom(roomId) {
        set((s) => ({ activeRoomId: roomId, views: { ...s.views, [roomId]: freshView() } }));
        const result = await api.open(roomId);
        if (!result.ok || !result.data) {
          patchView(roomId, {
            load: 'error',
            error: roomErrorMessage(result.ok ? { status: null } : result),
          });
          return;
        }
        await room.applyDetail(roomId, result.data);
        if (get().views[roomId]?.load !== 'ready') {
          return;
        }
        await receiving.syncHistory(roomId, true);
        set((s) => ({
          rooms: s.rooms.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)),
        }));
        void api.markRead(roomId);
      },

      closeRoom() {
        set({ activeRoomId: null });
      },

      async send(roomId, text) {
        const body = text.trim();
        if (!body) {
          return null;
        }
        if ([...body].length > MAX_MESSAGE_CHARS) {
          return TOO_LONG;
        }
        return await sending.enqueue(roomId, body);
      },

      async attach(roomId, file, caption) {
        if (!deps.storage) {
          return NO_FILES;
        }
        if (file.bytes.length > MAX_ATTACHMENT_BYTES) {
          return FILE_TOO_BIG;
        }
        const body = caption.trim();
        if ([...body].length > MAX_MESSAGE_CHARS) {
          return TOO_LONG;
        }
        const name = [...file.name.trim()].slice(0, MAX_NAME_CHARS).join('') || 'arquivo';
        const mime = [...file.mime].slice(0, MAX_NAME_CHARS).join('');
        return await sending.enqueue(roomId, body, { name, mime, bytes: file.bytes });
      },

      async download(roomId, messageId) {
        const ref = files.get(messageId);
        if (!deps.storage || ref?.roomId !== roomId) {
          return { ok: false, error: NO_ATTACHMENT };
        }
        if (downloading.has(messageId)) {
          return { ok: false, error: ALREADY_DOWNLOADING };
        }
        return await downloads.runDownload(messageId, ref, deps.storage);
      },

      async retry(roomId, messageId) {
        const message = get().views[roomId]?.messages.find((m) => m.id === messageId);
        if (message?.status !== 'failed') {
          return;
        }
        const outgoing = outbox.get(messageId);
        pending.set(messageId, {
          roomId,
          text: message.text,
          retried: false,
          ...(outgoing ? { file: outgoing.file } : {}),
        });
        const { error: _cleared, ...clean } = message;
        patchView(roomId, (v) => ({
          messages: v.messages.map((m) =>
            m.id === messageId ? { ...clean, status: 'sending' } : m,
          ),
        }));
        await sending.dispatch(messageId);
      },

      async loadOlder(roomId) {
        const view = get().views[roomId];
        if (!view || view.loadingOlder || view.nextBefore === null) {
          return;
        }
        patchView(roomId, { loadingOlder: true });
        const result = await api.history(roomId, { before: view.nextBefore, limit: PAGE_SIZE });
        if (!result.ok || !result.data) {
          patchView(roomId, { loadingOlder: false });
          return;
        }
        const decoded = await Promise.all(result.data.messages.map(room.decrypt));
        const nextBefore = result.data.nextBefore;
        patchView(roomId, (v) => ({
          messages: upsert(v.messages, decoded),
          nextBefore,
          loadingOlder: false,
        }));
      },

      typing(roomId) {
        const now = Date.now();
        const last = lastTypingSent.get(roomId);
        if (last !== undefined && now - last < TYPING_SEND_MS) {
          return;
        }
        lastTypingSent.set(roomId, now);
        void deps.send({ type: 'typing', roomId });
      },

      async changeMembers(roomId, members) {
        const detail = get().views[roomId]?.detail;
        const self = deps.self();
        const people = withKeys(members);
        const blocked = memberChangeBlock(Boolean(detail && self), members.length, people);
        if (blocked || !detail || !self || !people) {
          return blocked ?? NOT_OPEN;
        }
        const version = detail.keyVersion + 1;
        const roomKey = await generateAesKey();
        const envelopes = await sealFor(roomKey, people);
        const result = await api.changeMembers(roomId, { keyVersion: version, members: envelopes });
        if (result.ok) {
          keyring.set(keyId(roomId, version), roomKey);
          await Promise.all([room.refreshRoom(roomId), get().loadRooms()]);
          return null;
        }
        if (result.code === 'KEY_VERSION_CONFLICT') {
          await Promise.all([room.refreshRoom(roomId), get().loadRooms()]);
        }
        return roomErrorMessage(result);
      },

      async removeRoom(roomId) {
        const result = await api.remove(roomId);
        if (!result.ok) {
          return roomErrorMessage(result);
        }
        receiving.dropRoom(roomId);
        return null;
      },

      async handleEvent(event) {
        switch (event.type) {
          case 'message.new':
            await receiving.onMessage(event.message);
            return;
          case 'typing':
            if (event.userId !== deps.self()?.id) {
              receiving.showTyping(event.roomId, event.userId);
            }
            return;
          case 'room.created':
            await get().loadRooms();
            return;
          case 'room.updated':
            if (get().views[event.roomId]) {
              await room.refreshRoom(event.roomId);
            }
            await get().loadRooms();
            return;
          case 'room.removed':
            receiving.dropRoom(event.roomId);
            return;
          case 'error':
            await sending.handleSendError(event.code);
            return;
          default:
        }
      },

      setConnected(up) {
        set({ connected: up });
        if (up) {
          receiving.resync();
        } else {
          sending.failInFlight();
        }
      },

      async callKey(roomId) {
        const keyVersion = get().views[roomId]?.detail?.keyVersion;
        const roomKey =
          keyVersion === undefined ? undefined : keyring.get(keyId(roomId, keyVersion));
        if (keyVersion === undefined || !roomKey) {
          return null;
        }
        return { keyVersion, key: await deriveCallKey(roomKey, { roomId, keyVersion }) };
      },

      refreshRoom: room.refreshRoom,

      lock() {
        keyring.clear();
        files.clear();
        outbox.clear();
        downloading.clear();
        pending.clear();
        ctx.unacked = [];
        lastTypingSent.clear();
        for (const timer of typingTimers.values()) {
          clearTimeout(timer);
        }
        typingTimers.clear();
        set({ rooms: [], loaded: false, error: null, activeRoomId: null, views: {} });
      },
    };
  });
}
