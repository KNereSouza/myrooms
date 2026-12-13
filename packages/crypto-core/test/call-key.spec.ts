import { hkdfSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  decryptText,
  encryptText,
  exportAesKey,
  generateAesKey,
  importAesKey,
} from '../src/aes-gcm';
import { CALL_KEY_BYTES, deriveCallKey } from '../src/call-key';
import { subtle } from '../src/runtime';

/** Spec `chamadas.md`, itens 29 a 33: a chave da chamada vem da RoomKey por HKDF-SHA256. */
const ROOM = '3b241101-e2bb-4255-8caf-4136c566a962';
const OTHER_ROOM = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const RAW = new Uint8Array(32).map((_, i) => (i * 7 + 3) % 256);
const roomKey = (raw: Uint8Array<ArrayBuffer> = new Uint8Array(RAW)) => importAesKey(raw, true);
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');

describe('deriveCallKey (itens 29 a 32)', () => {
  it('devolve 32 bytes', async () => {
    const key = await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 1 });
    expect(CALL_KEY_BYTES).toBe(32);
    expect(key).toBeInstanceOf(Uint8Array);
    expect(key.length).toBe(32);
  });

  it('29. mesma RoomKey, sala e versão (dois aparelhos): os mesmos bytes', async () => {
    const a = await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 2 });
    const b = await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 2 });
    expect(hex(a)).toBe(hex(b));
  });

  it('é HKDF-SHA256 de verdade, sem sal, com info myrooms:call:v1:<sala>:<versão>', async () => {
    const info = `myrooms:call:v1:${ROOM}:4`;
    const expected = Buffer.from(hkdfSync('sha256', RAW, Buffer.alloc(0), info, 32));
    const key = await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 4 });
    expect(hex(key)).toBe(expected.toString('hex'));
  });

  it('vetor fixo do protocolo (desktop e celular precisam chegar nestes bytes)', async () => {
    const key = await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 1 });
    expect(hex(key)).toBe('d62df00256a0b28baac79f2e757a85221546b9ce61b873a89994dffd8e81e7d5');
  });

  it('30. outra sala ou outra versão: chave diferente', async () => {
    const base = hex(await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 1 }));
    const otherRoom = hex(
      await deriveCallKey(await roomKey(), { roomId: OTHER_ROOM, keyVersion: 1 }),
    );
    const otherVersion = hex(await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 2 }));
    expect(otherRoom).not.toBe(base);
    expect(otherVersion).not.toBe(base);
    expect(otherVersion).not.toBe(otherRoom);
  });

  it('32. outra RoomKey (outra versão da sala): chave diferente', async () => {
    const other = new Uint8Array(RAW).map((byte) => byte ^ 0xff);
    const a = await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 1 });
    const b = await deriveCallKey(await roomKey(other), { roomId: ROOM, keyVersion: 1 });
    expect(hex(a)).not.toBe(hex(b));
  });

  it('31. nunca é igual nem contém os bytes da RoomKey', async () => {
    const key = await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 1 });
    expect(hex(key)).not.toBe(hex(RAW));
    expect(hex(key)).not.toContain(hex(RAW.slice(0, 8)));
  });
});

describe('deriveCallKey: limpeza e uso da RoomKey (item 33)', () => {
  it('zera os bytes brutos da RoomKey exportados para a derivação', async () => {
    const exported: ArrayBuffer[] = [];
    const original = subtle().exportKey.bind(subtle());
    const spy = vi.spyOn(subtle(), 'exportKey').mockImplementation(async (...args) => {
      const result = await (original as (...a: unknown[]) => Promise<ArrayBuffer>)(...args);
      exported.push(result);
      return result;
    });
    try {
      await deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: 1 });
    } finally {
      spy.mockRestore();
    }
    expect(exported).toHaveLength(1);
    expect([...new Uint8Array(exported[0] as ArrayBuffer)].every((b) => b === 0)).toBe(true);
  });

  it('a RoomKey continua servindo para as mensagens depois da derivação', async () => {
    const key = await generateAesKey();
    await deriveCallKey(key, { roomId: ROOM, keyVersion: 1 });
    expect(await decryptText(key, await encryptText(key, 'oi'))).toBe('oi');
    expect(await exportAesKey(key)).toHaveLength(32);
  });

  it('RoomKey não exportável: erro claro, sem derivar', async () => {
    const locked = await importAesKey(new Uint8Array(RAW), false);
    await expect(deriveCallKey(locked, { roomId: ROOM, keyVersion: 1 })).rejects.toThrow(
      /exportável/,
    );
  });
});

describe('deriveCallKey: entradas inválidas', () => {
  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])('recusa keyVersion %s', async (v) => {
    await expect(deriveCallKey(await roomKey(), { roomId: ROOM, keyVersion: v })).rejects.toThrow(
      /keyVersion/,
    );
  });

  it('recusa sala vazia', async () => {
    await expect(deriveCallKey(await roomKey(), { roomId: '', keyVersion: 1 })).rejects.toThrow(
      /roomId/,
    );
  });
});
