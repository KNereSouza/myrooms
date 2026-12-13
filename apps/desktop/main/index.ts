import { join } from 'node:path';
import { colors } from '@myrooms/design-tokens';
import { app, BrowserWindow } from 'electron';
import { authClient } from './auth/auth';
import { mainEnv } from './env';
import { registerAccountIpc } from './ipc/account-ipc';
import { registerCallsIpc } from './ipc/calls-ipc';
import { registerFilesIpc } from './ipc/files-ipc';
import { registerFriendsIpc } from './ipc/friends-ipc';
import { registerRealtimeIpc } from './ipc/realtime-ipc';
import { registerRoomsIpc } from './ipc/rooms-ipc';
import { registerUsersIpc } from './ipc/users-ipc';
import { registerCaptureIpc } from './media/capture';
import { applySecurityPolicy } from './security/security';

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

  // Diagnóstico: um renderer quebrado vira tela preta sem pista nenhuma. Erros e avisos do console,
  // falha de carregamento e queda do processo vão para o log do main (stderr).
  win.webContents.on('console-message', (event) => {
    if (event.level === 'error' || event.level === 'warning') {
      console.error(
        `[renderer ${event.level}] ${event.message} (${event.sourceId}:${event.lineNumber})`,
      );
    }
  });
  win.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`[renderer] falha ao carregar ${url}: ${code} ${description}`);
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[renderer] processo encerrado: ${details.reason}`);
  });

  const devUrl = mainEnv.ELECTRON_RENDERER_URL;
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(import.meta.dirname, '../renderer/index.html'));
  }
}

// SSO pelo navegador do sistema: registra o scheme `dev.myrooms.desktop://` e as pontes de auth.
// Precisa rodar antes do `ready` (o scheme é registrado como privilegiado).
// Com configuração, o plugin liga só o que for `true`. `csp: false`: ele injetaria um cabeçalho
// `connect-src 'self' <API>` que se soma à CSP do `index.html` e bloquearia o LiveKit (outro host);
// a única CSP do app é a do `index.html`. O scheme (deep link) e as pontes IPC seguem ligados.
authClient.setupMain({ csp: false, scheme: true, bridges: true });

void app.whenReady().then(() => {
  // Empacotado, o ícone vem do bundle (electron-builder). Em dev, aplica o mesmo no Dock.
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock?.setIcon(join(import.meta.dirname, '../../resources/icon.png'));
  }
  applySecurityPolicy();
  registerCaptureIpc();
  registerUsersIpc();
  registerFriendsIpc();
  registerRoomsIpc();
  registerFilesIpc();
  registerCallsIpc();
  registerAccountIpc();
  registerRealtimeIpc();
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
