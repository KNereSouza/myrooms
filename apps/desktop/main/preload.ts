import { setupRenderer } from '@better-auth/electron/preload';
import { DESKTOP_AUTH } from '@myrooms/shared-types';
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type MyroomsBridge } from './bridge-types';

const bridge: MyroomsBridge = {
  platform: process.platform,
  users: {
    me: () => ipcRenderer.invoke(IPC.usersMe),
    uploadKeys: (keys) => ipcRenderer.invoke(IPC.usersUploadKeys, keys),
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
