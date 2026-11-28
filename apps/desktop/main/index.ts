import { join } from 'node:path';
import { colors } from '@myrooms/design-tokens';
import { app, BrowserWindow } from 'electron';
import { registerCaptureIpc } from './capture';
import { mainEnv } from './env';
import { applySecurityPolicy } from './security';

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: colors.dark.bg,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  win.once('ready-to-show', () => win.show());

  const devUrl = mainEnv.ELECTRON_RENDERER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  }
}

void app.whenReady().then(() => {
  // Empacotado, o ícone vem do bundle (electron-builder). Em dev, aplica o mesmo no Dock.
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock?.setIcon(join(import.meta.dirname, '../../resources/icon.png'));
  }
  applySecurityPolicy();
  registerCaptureIpc();
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
