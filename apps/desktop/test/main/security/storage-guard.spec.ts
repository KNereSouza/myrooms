import type { StorageApi } from '@myrooms/client-core';
import type { PresignedUrl } from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { guardStorage } from '../../../main/security/storage-guard';

const ROOM = '3b241101-e2bb-4255-8caf-4136c566a962';
const target = (
  n: number,
  headers = { 'content-type': 'application/octet-stream' },
): PresignedUrl => ({
  url: `http://bucket.test/obj-${n}?sig=${n}`,
  key: `rooms/${ROOM}/obj-${n}`,
  expiresAt: '2026-12-12T10:05:00Z',
  headers,
});

function setup(issue: (n: number) => PresignedUrl = target) {
  let n = 0;
  const api = {
    presign: vi.fn<StorageApi['presign']>(() => Promise.resolve({ ok: true, data: issue(++n) })),
    put: vi.fn<StorageApi['put']>(() => Promise.resolve(true)),
    get: vi.fn<StorageApi['get']>(() => Promise.resolve({ status: 200, bytes: new Uint8Array(1) })),
  };
  return { api, guarded: guardStorage(api, 3) };
}
const input = { op: 'put' as const, roomId: ROOM, size: 10 };

describe('guardStorage: o main só trafega para URLs que ele mesmo recebeu do presign', () => {
  it('presign é repassado e a URL emitida passa a valer para PUT e GET', async () => {
    const { api, guarded } = setup();

    const signed = await guarded.presign(input);
    const url = signed.ok && signed.data ? signed.data : target(1);

    expect(api.presign).toHaveBeenCalledWith(input);
    expect(await guarded.put(url, new Uint8Array(4))).toBe(true);
    expect((await guarded.get(url.url)).status).toBe(200);
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.get).toHaveBeenCalledWith(url.url);
  });

  it('PUT numa URL que o main nunca emitiu: recusa, sem rede', async () => {
    const { api, guarded } = setup();

    expect(await guarded.put(target(99), new Uint8Array(4))).toBe(false);
    expect(api.put).not.toHaveBeenCalled();
  });

  it('GET numa URL que o main nunca emitiu (ex.: um serviço interno): recusa, sem rede', async () => {
    const { api, guarded } = setup();
    await guarded.presign(input);

    expect(await guarded.get('http://169.254.169.254/latest/meta-data')).toEqual({
      status: null,
      bytes: null,
    });
    expect(api.get).not.toHaveBeenCalled();
  });

  it('os cabeçalhos do PUT são os que o servidor assinou, nunca os do renderer', async () => {
    const { api, guarded } = setup();
    await guarded.presign(input);
    const issued = target(1);

    await guarded.put(
      { ...issued, headers: { cookie: 'roubado', 'x-evil': '1' } },
      new Uint8Array(4),
    );

    expect(api.put.mock.calls[0]?.[0]).toEqual(issued);
  });

  it('o corpo precisa ser bytes (Uint8Array)', async () => {
    const { api, guarded } = setup();
    await guarded.presign(input);

    expect(await guarded.put(target(1), 'texto' as unknown as Uint8Array<ArrayBuffer>)).toBe(false);
    expect(await guarded.put(target(1), { length: 4 } as unknown as Uint8Array<ArrayBuffer>)).toBe(
      false,
    );
    expect(api.put).not.toHaveBeenCalled();
  });

  it('presign que falha, ou sem corpo, não libera URL nenhuma', async () => {
    const { api, guarded } = setup();
    api.presign.mockResolvedValueOnce({ ok: false, status: 429, code: 'RATE_LIMITED' });
    api.presign.mockResolvedValueOnce({ ok: true, data: null });

    expect((await guarded.presign(input)).ok).toBe(false);
    expect((await guarded.presign(input)).ok).toBe(true);

    expect(await guarded.put(target(1), new Uint8Array(1))).toBe(false);
  });

  it('guarda só as últimas N URLs: a mais antiga deixa de valer', async () => {
    const { guarded } = setup();
    for (let i = 0; i < 4; i++) {
      await guarded.presign(input);
    }

    expect(await guarded.put(target(1), new Uint8Array(1))).toBe(false);
    expect(await guarded.put(target(2), new Uint8Array(1))).toBe(true);
    expect(await guarded.put(target(4), new Uint8Array(1))).toBe(true);
  });
});
