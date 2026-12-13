import { describe, expect, it } from 'vitest';
import { ConnectionRegistry, type WsSocket } from '../../../src/shared/ws/connection-registry';

function fakeSocket(): WsSocket & { sent: string[]; closed: [number, string][] } {
  const sent: string[] = [];
  const closed: [number, string][] = [];
  return {
    sent,
    closed,
    readyState: 1,
    send: (d) => sent.push(d),
    close: (code = 1000, reason = '') => closed.push([code, reason]),
  };
}

describe('ConnectionRegistry', () => {
  it('entrega eventos para todas as conexões do usuário', () => {
    const reg = new ConnectionRegistry();
    const desktop = fakeSocket();
    const mobile = fakeSocket();
    reg.add('u1', desktop, 's1');
    reg.add('u1', mobile, 's2');
    expect(reg.sendToUser('u1', { type: 'pong' })).toBe(2);
    expect(desktop.sent).toEqual(['{"type":"pong"}']);
  });

  it('sinaliza quando a última conexão sai', () => {
    const reg = new ConnectionRegistry();
    const a = fakeSocket();
    const b = fakeSocket();
    reg.add('u1', a, 's1');
    reg.add('u1', b, 's2');
    expect(reg.remove('u1', a)).toBe(false);
    expect(reg.remove('u1', b)).toBe(true);
    expect(reg.isOnline('u1')).toBe(false);
  });

  describe('fechar por sessão', () => {
    it('closeSessions fecha só os sockets daquelas sessões', () => {
      const reg = new ConnectionRegistry();
      const desktop = fakeSocket();
      const mobile = fakeSocket();
      reg.add('u1', desktop, 's1');
      reg.add('u1', mobile, 's2');

      const closed = reg.closeSessions('u1', ['s2'], 4401, 'SESSION_REVOKED');

      expect(closed).toBe(1);
      expect(mobile.closed).toEqual([[4401, 'SESSION_REVOKED']]);
      expect(desktop.closed).toEqual([]);
    });

    it('fecha todas as conexões da mesma sessão (duas abas)', () => {
      const reg = new ConnectionRegistry();
      const a = fakeSocket();
      const b = fakeSocket();
      reg.add('u1', a, 's1');
      reg.add('u1', b, 's1');

      expect(reg.closeSessions('u1', ['s1'], 4401, 'X')).toBe(2);
    });

    it('não fecha sessão de outro usuário com o mesmo id, nem id desconhecido', () => {
      const reg = new ConnectionRegistry();
      const other = fakeSocket();
      reg.add('u2', other, 's1');

      expect(reg.closeSessions('u1', ['s1', 'nao-existe'], 4401, 'X')).toBe(0);
      expect(other.closed).toEqual([]);
    });

    it('closeUser fecha todas as conexões do usuário e só as dele', () => {
      const reg = new ConnectionRegistry();
      const a = fakeSocket();
      const b = fakeSocket();
      const other = fakeSocket();
      reg.add('u1', a, 's1');
      reg.add('u1', b, 's2');
      reg.add('u2', other, 's3');

      expect(reg.closeUser('u1', 4403, 'BANNED')).toBe(2);
      expect(a.closed).toEqual([[4403, 'BANNED']]);
      expect(b.closed).toEqual([[4403, 'BANNED']]);
      expect(other.closed).toEqual([]);
    });

    it('closeUser de quem não está conectado devolve 0', () => {
      expect(new ConnectionRegistry().closeUser('ninguem', 4403, 'BANNED')).toBe(0);
    });
  });
});
