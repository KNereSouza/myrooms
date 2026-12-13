import { writeFile } from 'node:fs/promises';
import { createStorageApi } from '@myrooms/client-core';
import type { PresignedUrl, PresignInput } from '@myrooms/shared-types';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { authClient } from '../auth/auth';
import { IPC } from '../bridge-types';
import { mainEnv } from '../env';
import { saveFile } from '../files/save-file';
import { assertTrustedSender } from '../security/security';
import { guardStorage } from '../security/storage-guard';

/**
 * IPC dos anexos. O cookie e o tráfego com o bucket ficam no main (sem CORS, e o renderer nunca
 * fala com o bucket): os bytes que passam aqui já chegam **cifrados** do renderer, e o arquivo
 * decifrado só volta para ser salvo onde a pessoa escolher no diálogo do sistema.
 */
export function registerFilesIpc(): void {
  const storage = guardStorage(
    createStorageApi({
      fetch,
      baseUrl: mainEnv.VITE_API_URL,
      getCookie: () => authClient.getCookie(),
    }),
  );

  ipcMain.handle(IPC.storagePresign, (event, input: PresignInput) => {
    assertTrustedSender(event);
    return storage.presign(input);
  });
  ipcMain.handle(IPC.storagePut, (event, target: PresignedUrl, blob: Uint8Array<ArrayBuffer>) => {
    assertTrustedSender(event);
    return storage.put(target, blob);
  });
  ipcMain.handle(IPC.storageGet, (event, url: string) => {
    assertTrustedSender(event);
    return storage.get(url);
  });
  ipcMain.handle(IPC.filesSave, (event, file: unknown) => {
    assertTrustedSender(event);
    const window = BrowserWindow.fromWebContents(event.sender);
    return saveFile(
      {
        downloadsDir: app.getPath('downloads'),
        showSaveDialog: (options) =>
          window ? dialog.showSaveDialog(window, options) : dialog.showSaveDialog(options),
        writeFile,
      },
      file,
    );
  });
}
