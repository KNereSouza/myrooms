import { setupRenderer } from '@better-auth/electron/preload';
import { DESKTOP_AUTH } from '@myrooms/shared-types';
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type MyroomsBridge } from './bridge-types';

/** Assina um canal do main; devolve o cancelamento. */
function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T) => cb(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const bridge: MyroomsBridge = {
  platform: process.platform,
  users: {
    me: () => ipcRenderer.invoke(IPC.usersMe),
    uploadKeys: (keys) => ipcRenderer.invoke(IPC.usersUploadKeys, keys),
  },
  friends: {
    list: () => ipcRenderer.invoke(IPC.friendsList),
    request: (email) => ipcRenderer.invoke(IPC.friendsRequest, email),
    respond: (id, action) => ipcRenderer.invoke(IPC.friendsRespond, id, action),
    remove: (id) => ipcRenderer.invoke(IPC.friendsRemove, id),
  },
  rooms: {
    list: () => ipcRenderer.invoke(IPC.roomsList),
    open: (id) => ipcRenderer.invoke(IPC.roomsOpen, id),
    create: (input) => ipcRenderer.invoke(IPC.roomsCreate, input),
    changeMembers: (id, input) => ipcRenderer.invoke(IPC.roomsChangeMembers, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.roomsRemove, id),
    markRead: (id) => ipcRenderer.invoke(IPC.roomsMarkRead, id),
    history: (id, query) => ipcRenderer.invoke(IPC.roomsHistory, id, query),
  },
  storage: {
    presign: (input) => ipcRenderer.invoke(IPC.storagePresign, input),
    put: (target, blob) => ipcRenderer.invoke(IPC.storagePut, target, blob),
    get: (url) => ipcRenderer.invoke(IPC.storageGet, url),
  },
  calls: {
    token: (roomId, keyVersion) => ipcRenderer.invoke(IPC.callsToken, roomId, keyVersion),
    active: () => ipcRenderer.invoke(IPC.callsActive),
  },
  files: {
    save: (file) => ipcRenderer.invoke(IPC.filesSave, file),
  },
  account: {
    listSessions: () => ipcRenderer.invoke(IPC.accountSessions),
    revokeSession: (id) => ipcRenderer.invoke(IPC.accountRevokeSession, id),
    revokeOthers: () => ipcRenderer.invoke(IPC.accountRevokeOthers),
    changeVault: (input) => ipcRenderer.invoke(IPC.accountChangeVault, input),
  },
  system: {
    idleSeconds: () => ipcRenderer.invoke(IPC.systemIdleSeconds),
  },
  realtime: {
    start: () => ipcRenderer.invoke(IPC.realtimeStart),
    stop: () => ipcRenderer.invoke(IPC.realtimeStop),
    setPresence: (status) => ipcRenderer.invoke(IPC.realtimeSetPresence, status),
    send: (event) => ipcRenderer.invoke(IPC.realtimeSend, event),
    onEvent: (cb) => subscribe(IPC.realtimeEvent, cb),
    onConnection: (cb) => subscribe(IPC.realtimeConnection, cb),
    onEnded: (cb) => subscribe(IPC.realtimeEnded, cb),
  },
  media: {
    getSources: (options) => ipcRenderer.invoke(IPC.getSources, options),
    selectSource: (sourceId, withSystemAudio) =>
      ipcRenderer.invoke(IPC.selectSource, sourceId, withSystemAudio),
  },
};

contextBridge.exposeInMainWorld('myrooms', bridge);
// Pontes de auth do plugin (`window.getUser`, `requestAuth`, `signOut`, `on*`); mesmo `channelPrefix`
// do cliente no main.
setupRenderer({ channelPrefix: DESKTOP_AUTH.channelPrefix });
