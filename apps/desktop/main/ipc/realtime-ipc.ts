import { createRealtime, toWebSocketUrl } from '@myrooms/client-core';
import { clientWsEventSchema, settablePresenceSchema } from '@myrooms/shared-types';
import { BrowserWindow, ipcMain } from 'electron';
import WebSocket from 'ws';
import { authClient } from '../auth/auth';
import { IPC } from '../bridge-types';
import { mainEnv } from '../env';
import { assertTrustedSender } from '../security/security';

const broadcast = (channel: string, payload: unknown) => {
  for (const win of BrowserWindow.getAllWindows()) {
    win.webContents.send(channel, payload);
  }
};

/**
 * Liga a conexão em tempo real aos renderers: o renderer manda iniciar (quando a sessão está
 * pronta) e parar (ao sair); eventos e o estado da conexão voltam por IPC. O cookie é lido a cada
 * tentativa, então uma sessão renovada vale na próxima reconexão.
 */
export function registerRealtimeIpc(): void {
  const realtime = createRealtime({
    connect: () =>
      new WebSocket(toWebSocketUrl(mainEnv.VITE_API_URL), {
        headers: { cookie: authClient.getCookie() },
      }),
    onEvent: (event) => broadcast(IPC.realtimeEvent, event),
    onConnection: (up) => broadcast(IPC.realtimeConnection, up),
    onEnded: (reason) => broadcast(IPC.realtimeEnded, reason),
  });

  ipcMain.handle(IPC.realtimeStart, (event) => {
    assertTrustedSender(event);
    realtime.start();
  });
  ipcMain.handle(IPC.realtimeStop, (event) => {
    assertTrustedSender(event);
    realtime.stop();
  });
  ipcMain.handle(IPC.realtimeSend, (event, raw: unknown) => {
    assertTrustedSender(event);
    const chat = clientWsEventSchema.parse(raw);
    // Só chat passa por aqui: ping e presença têm os seus canais.
    if (chat.type !== 'message.send' && chat.type !== 'typing') {
      throw new Error('evento não permitido');
    }
    return realtime.send(chat);
  });
  ipcMain.handle(IPC.realtimeSetPresence, (event, raw: unknown) => {
    assertTrustedSender(event);
    realtime.setPresence(settablePresenceSchema.parse(raw));
  });
}
