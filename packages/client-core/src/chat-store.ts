import {
  decryptMessage,
  encryptMessage,
  generateAesKey,
  importPublicKey,
  MAX_MESSAGE_CHARS,
  openRoomKey,
  sealRoomKey,
} from '@myrooms/crypto-core';
import type {
  ClientWsEvent,
  CreateRoomInput,
  EncryptedMessage,
  PublicUser,
  RoomDetail,
  RoomSummary,
  ServerWsEvent,
} from '@myrooms/shared-types';
import { GROUP_MEMBERS } from '@myrooms/shared-types';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { roomErrorMessage, sendErrorMessage } from './room-errors';
import type { RoomsApi } from './rooms-api';

/** Texto que aparece no lugar de uma mensagem que não decifra. */
export const UNREADABLE_TEXT = '[mensagem ilegível]';

/** Quem está logada e com o cofre aberto. `null`: bloqueada (nada se cifra nem se abre). */
export interface ChatSelf {
  id: string;
  /** Chave pública (SPKI, Base64): é para ela que a RoomKey é selada. */
  publicKey: string;
  privateKey: CryptoKey;
}

export interface ChatDeps {
  api: RoomsApi;
  /**
   * Envia pelo WebSocket. `false` se não há conexão (nada foi enviado). Pode ser assíncrono (no
   * desktop o socket vive no processo main, atrás de um IPC).
   */
  send(event: ClientWsEvent): boolean | Promise<boolean>;
  self(): ChatSelf | null;
  /** UUID novo (o id da mensagem é escolhido pelo cliente). Padrão: `crypto.randomUUID`. */
  uuid?: () => string;
}

export type MessageStatus = 'sending' | 'sent' | 'failed';

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  text: string;
  /** O texto é o aviso de "ilegível": versão de chave que não temos ou bytes que não decifram. */
  unreadable: boolean;
  createdAt: string;
  keyVersion: number;
  status: MessageStatus;
  /** Só em `failed`: o que aconteceu, na voz da marca. */
  error?: string;
}

export type RoomLoad = 'loading' | 'ready' | 'unreadable' | 'error';

/** A sala aberta numa tela: detalhes, mensagens decifradas e o que acontece nela agora. */
export interface RoomView {
  load: RoomLoad;
  error: string | null;
  detail: RoomDetail | null;
  /** Em ordem de envio (a mais antiga primeiro). */
  messages: ChatMessage[];
  /** Cursor da página anterior do histórico; `null` quando não há mais. */
  nextBefore: string | null;
  loadingOlder: boolean;
  /** Ids de quem está digitando agora. */
  typing: string[];
}

export interface NewRoom {
  type: 'dm' | 'group';
  name?: string;
  /** As outras pessoas (a própria é incluída), com a chave pública de cada uma. */
  members: PublicUser[];
}

export interface ChatState {
  rooms: RoomSummary[];
  loaded: boolean;
  error: string | null;
  connected: boolean;
  activeRoomId: string | null;
  views: Record<string, RoomView>;
  loadRooms(): Promise<void>;
  createRoom(input: NewRoom): Promise<{ roomId: string } | { error: string }>;
  openRoom(roomId: string): Promise<void>;
  closeRoom(): void;
  /** Devolve `null` se a mensagem foi aceita para envio, ou a mensagem do erro. */
  send(roomId: string, text: string): Promise<string | null>;
  retry(roomId: string, messageId: string): Promise<void>;
  loadOlder(roomId: string): Promise<void>;
  /** A pessoa está digitando (no máximo um aviso a cada 2 s). */
  typing(roomId: string): void;
  /** Troca a lista **completa** de membros (gera a RoomKey nova). `null` se deu certo. */
  changeMembers(roomId: string, members: PublicUser[]): Promise<string | null>;
  /** Exclui o grupo para todos (só o admin). `null` se deu certo. */
  removeRoom(roomId: string): Promise<string | null>;
  handleEvent(event: ServerWsEvent): Promise<void>;
  setConnected(up: boolean): void;
  /** Esquece tudo: salas, texto decifrado e RoomKeys (sair da conta ou bloquear o cofre). */
  lock(): void;
}

const PAGE_SIZE = 50;
const TYPING_SHOW_MS = 4000;
const TYPING_SEND_MS = 2000;
const NOT_OPEN = 'essa sala não está aberta.';
const NO_VAULT = 'desbloqueie o cofre para continuar.';
const NO_KEYS = 'alguém ainda não criou a frase-senha.';
const TOO_FEW = `um grupo precisa de pelo menos ${GROUP_MEMBERS.min} pessoas.`;
const OFFLINE = 'sem conexão. toque em [tentar de novo].';

const keyId = (roomId: string, version: number) => `${roomId}:${version}`;
const byTime = (a: ChatMessage, b: ChatMessage) =>
  a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt.localeCompare(b.createdAt);
const sortRooms = (rooms: RoomSummary[]) =>
  [...rooms].sort((a, b) =>
    (b.lastMessageAt ?? b.createdAt).localeCompare(a.lastMessageAt ?? a.createdAt),
  );

/** O corpo de `POST /api/rooms`: DM não leva nome; grupo leva. */
function roomBody(input: NewRoom, members: CreateRoomInput['members']): CreateRoomInput {
  return input.type === 'dm'
    ? { type: 'dm', members }
    : { type: 'group', name: input.name ?? '', members };
}

/** Por que a troca de membros não pode nem começar (`null` se pode). */
function memberChangeBlock(open: boolean, count: number, people: unknown): string | null {
  if (!open) {
    return NOT_OPEN;
  }
  if (count < GROUP_MEMBERS.min) {
    return TOO_FEW;
  }
  return people ? null : NO_KEYS;
}

const freshView = (): RoomView => ({
  load: 'loading',
  error: null,
  detail: null,
  messages: [],
  nextBefore: null,
  loadingOlder: false,
  typing: [],
});

/** Junta por `id` (a mais nova versão vence) e ordena. */
function upsert(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) {
    byId.set(m.id, m);
  }
  return [...byId.values()].sort(byTime);
}

/**
 * Estado do chat (salas, mensagens, digitação) para desktop e mobile. A rede e as chaves entram por
 * `deps`; as RoomKeys vivem **só em memória** (um mapa fora do estado) e somem em `lock`. O texto
 * decifrado só existe aqui, nunca vai para disco.
 */
export function createChatStore(deps: ChatDeps): StoreApi<ChatState> {
  const { api } = deps;
  const newId = deps.uuid ?? (() => crypto.randomUUID());
  const keyring = new Map<string, CryptoKey>();
  const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const lastTypingSent = new Map<string, number>();
  /** Envios em andamento, para reenviar (STALE_KEY_VERSION, tentar de novo). */
  const pending = new Map<string, { roomId: string; text: string; retried: boolean }>();
  /** Ids enviados e ainda sem resposta, na ordem: o `error` do servidor vale para o primeiro. */
  let unacked: string[] = [];

  return createStore<ChatState>((set, get) => {
    const patchView = (
      roomId: string,
      patch: Partial<RoomView> | ((v: RoomView) => Partial<RoomView>),
    ) =>
      set((s) => {
        const view = s.views[roomId];
        if (!view) {
          return s;
        }
        const next = typeof patch === 'function' ? patch(view) : patch;
        return { views: { ...s.views, [roomId]: { ...view, ...next } } };
      });

    const patchMessage = (roomId: string, id: string, patch: Partial<ChatMessage>) =>
      patchView(roomId, (v) => ({
        messages: v.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }));

    const fail = (id: string, error: string) => {
      const p = pending.get(id);
      pending.delete(id);
      unacked = unacked.filter((u) => u !== id);
      if (p) {
        patchMessage(p.roomId, id, { status: 'failed', error });
      }
    };

    const decrypt = async (m: EncryptedMessage): Promise<ChatMessage> => {
      const base = {
        id: m.id,
        roomId: m.roomId,
        senderId: m.senderId,
        createdAt: m.createdAt,
        keyVersion: m.keyVersion,
        status: 'sent' as const,
      };
      const key = keyring.get(keyId(m.roomId, m.keyVersion));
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
      // Entra na fila **antes** de enviar: com o socket atrás de um IPC, o ack pode chegar antes da
      // resposta do envio, e a fila precisa já ter o id para o ack tirá-lo.
      unacked.push(id);
      const sent = await deps.send({
        type: 'message.send',
        id,
        roomId: p.roomId,
        keyVersion: detail.keyVersion,
        ciphertext: payload.ciphertext,
        iv: payload.iv,
      });
      if (!sent) {
        fail(id, OFFLINE);
      }
    };

    /** STALE_KEY_VERSION: busca as chaves de novo e reenvia **uma** vez. `true` se reenviou. */
    const resendAfterStale = async (id: string, p: { roomId: string; retried: boolean }) => {
      if (p.retried) {
        return false;
      }
      p.retried = true;
      if (!(await refreshRoom(p.roomId))) {
        return false;
      }
      await transmit(id);
      return true;
    };

    /** O servidor respondeu `error` a um envio: vale para o envio mais antigo ainda sem resposta. */
    const handleSendError = async (code: string) => {
      const id = unacked.shift();
      const p = id ? pending.get(id) : undefined;
      if (!id || !p) {
        return;
      }
      if (code === 'STALE_KEY_VERSION' && (await resendAfterStale(id, p))) {
        return;
      }
      fail(id, sendErrorMessage(code));
    };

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
      unacked = unacked.filter((u) => u !== message.id);
      pending.delete(message.id);
      const view = get().views[message.roomId];
      if (!get().rooms.some((r) => r.id === message.roomId)) {
        await get().loadRooms();
      }
      const shown =
        message.roomId === get().activeRoomId || view?.messages.some((m) => m.id === message.id);
      if (view && shown) {
        const decoded = await decrypt(message);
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
      const decoded = await Promise.all(result.data.messages.map(decrypt));
      const nextBefore = result.data.nextBefore;
      patchView(roomId, (v) => ({
        messages: upsert(v.messages, decoded),
        ...(resetCursor ? { nextBefore } : {}),
      }));
    };

    /** Seladas para cada pessoa (inclusive quem cria): a mesma RoomKey, um envelope por chave pública. */
    const sealFor = async (roomKey: CryptoKey, people: Array<{ id: string; publicKey: string }>) =>
      Promise.all(
        people.map(async (p) => ({
          userId: p.id,
          encryptedRoomKey: await sealRoomKey(roomKey, await importPublicKey(p.publicKey)),
        })),
      );

    const withKeys = (members: PublicUser[]) =>
      members.every((m) => m.publicKey !== null)
        ? members.map((m) => ({ id: m.id, publicKey: m.publicKey as string }))
        : null;

    /** Reconectou: a lista e a sala aberta podem ter perdido eventos; busca de novo. */
    const resync = () => {
      void get().loadRooms();
      const active = get().activeRoomId;
      if (active && get().views[active]?.load === 'ready') {
        void syncHistory(active, false);
      }
    };

    /** A conexão caiu: o que estava em voo vira "falhou" (o `message.new` depois corrige). */
    const failInFlight = () => {
      for (const id of [...pending.keys()]) {
        fail(id, OFFLINE);
      }
    };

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
        await applyDetail(roomId, result.data);
        if (get().views[roomId]?.load !== 'ready') {
          return;
        }
        await syncHistory(roomId, true);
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
          return 'mensagem longa demais (máximo 4.000 caracteres).';
        }
        const self = deps.self();
        const view = get().views[roomId];
        if (!self || view?.load !== 'ready' || !view.detail) {
          return NOT_OPEN;
        }
        const id = newId();
        const { keyVersion } = view.detail;
        pending.set(id, { roomId, text: body, retried: false });
        patchView(roomId, (v) => ({
          messages: upsert(v.messages, [
            {
              id,
              roomId,
              senderId: self.id,
              text: body,
              unreadable: false,
              createdAt: new Date(Date.now()).toISOString(),
              keyVersion,
              status: 'sending',
            },
          ]),
        }));
        await transmit(id);
        return null;
      },

      async retry(roomId, messageId) {
        const message = get().views[roomId]?.messages.find((m) => m.id === messageId);
        if (message?.status !== 'failed') {
          return;
        }
        pending.set(messageId, { roomId, text: message.text, retried: false });
        const { error: _cleared, ...clean } = message;
        patchView(roomId, (v) => ({
          messages: v.messages.map((m) =>
            m.id === messageId ? { ...clean, status: 'sending' } : m,
          ),
        }));
        await transmit(messageId);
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
        const decoded = await Promise.all(result.data.messages.map(decrypt));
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
          await Promise.all([refreshRoom(roomId), get().loadRooms()]);
          return null;
        }
        if (result.code === 'KEY_VERSION_CONFLICT') {
          await Promise.all([refreshRoom(roomId), get().loadRooms()]);
        }
        return roomErrorMessage(result);
      },

      async removeRoom(roomId) {
        const result = await api.remove(roomId);
        if (!result.ok) {
          return roomErrorMessage(result);
        }
        dropRoom(roomId);
        return null;
      },

      async handleEvent(event) {
        switch (event.type) {
          case 'message.new':
            await onMessage(event.message);
            return;
          case 'typing':
            if (event.userId !== deps.self()?.id) {
              showTyping(event.roomId, event.userId);
            }
            return;
          case 'room.created':
            await get().loadRooms();
            return;
          case 'room.updated':
            if (get().views[event.roomId]) {
              await refreshRoom(event.roomId);
            }
            await get().loadRooms();
            return;
          case 'room.removed':
            dropRoom(event.roomId);
            return;
          case 'error':
            await handleSendError(event.code);
            return;
          default:
        }
      },

      setConnected(up) {
        set({ connected: up });
        if (up) {
          resync();
        } else {
          failInFlight();
        }
      },

      lock() {
        keyring.clear();
        pending.clear();
        unacked = [];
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
