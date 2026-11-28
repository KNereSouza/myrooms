import { describe, expect, it } from 'vitest';
import { ConnectionRegistry, type WsSocket } from './connection-registry';

function fakeSocket(): WsSocket & { sent: string[] } {
  const sent: string[] = [];
  return { sent, readyState: 1, send: (d) => sent.push(d) };
}

describe('ConnectionRegistry', () => {
  it('entrega eventos para todas as conexões do usuário', () => {
    const reg = new ConnectionRegistry();
    const desktop = fakeSocket();
    const mobile = fakeSocket();
    reg.add('u1', desktop);
    reg.add('u1', mobile);
    expect(reg.sendToUser('u1', { type: 'pong' })).toBe(2);
    expect(desktop.sent).toEqual(['{"type":"pong"}']);
  });

  it('sinaliza quando a última conexão sai', () => {
    const reg = new ConnectionRegistry();
    const a = fakeSocket();
    const b = fakeSocket();
    reg.add('u1', a);
    reg.add('u1', b);
    expect(reg.remove('u1', a)).toBe(false);
    expect(reg.remove('u1', b)).toBe(true);
    expect(reg.isOnline('u1')).toBe(false);
  });
});
