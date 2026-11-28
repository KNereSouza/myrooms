import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type MyroomsBridge } from './bridge-types';

const bridge: MyroomsBridge = {
  platform: process.platform,
  media: {
    getSources: (options) => ipcRenderer.invoke(IPC.getSources, options),
    selectSource: (sourceId, withSystemAudio) =>
      ipcRenderer.invoke(IPC.selectSource, sourceId, withSystemAudio),
  },
};

contextBridge.exposeInMainWorld('myrooms', bridge);
