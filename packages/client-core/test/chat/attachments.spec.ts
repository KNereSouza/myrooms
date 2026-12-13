import {
  MAX_ATTACHMENT_BYTES as CRYPTO_MAX,
  ATTACHMENT_META_MAX_CHARS as CRYPTO_META_MAX,
  decryptAttachment,
  encryptAttachment,
  generateAesKey,
} from '@myrooms/crypto-core';
import {
  ATTACHMENT_BLOB_OVERHEAD_BYTES,
  ATTACHMENT_META_MAX_CHARS,
  MAX_ATTACHMENT_BYTES,
  type PresignedUrl,
} from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import {
  downloadAttachment,
  formatFileSize,
  type StorageApi,
  safeFileName,
  uploadAttachment,
} from '../../src/chat/attachments';

/** Spec `anexos.md`, linhas 33 a 36 e 40 a 43. Criptografia real; só a rede é simulada. */
const ROOM = '3b241101-e2bb-4255-8caf-4136c566a962';
const KEY = `rooms/${ROOM}/7c9e6679-7425-40de-944b-e07fc1f90ae7`;
const target = (over: Partial<PresignedUrl> = {}): PresignedUrl => ({
  url: 'http://bucket.test/obj?sig=1',
  key: KEY,
  expiresAt: '2026-12-12T10:05:00Z',
  headers: { 'content-type': 'application/octet-stream' },
  ...over,
});
const bytes = (n: number) => new Uint8Array(n).map((_, i) => i % 251);
const ok = <T>(data: T) => Promise.resolve({ ok: true as const, data });

function fakeStorage(over: Partial<StorageApi> = {}) {
  return {
    presign: vi.fn<StorageApi['presign']>(over.presign ?? (() => ok(target()))),
    put: vi.fn<StorageApi['put']>(over.put ?? (() => Promise.resolve(true))),
    get: vi.fn<StorageApi['get']>(
      over.get ?? (() => Promise.resolve({ status: 404, bytes: null })),
    ),
  };
}

/** Separador, "..", controle C0/C1 ou controle de direção no nome? */
function hasUnsafe(name: string): boolean {
  return (
    /[/\\]|\.\./.test(name) ||
    [...name].some((c) => {
      const code = c.codePointAt(0) ?? 0;
      return code < 0x20 || (code >= 0x7f && code <= 0x9f) || (code >= 0x202a && code <= 0x202e);
    })
  );
}

describe('constantes em sincronia com o crypto-core e o shared-types', () => {
  it('limites e sobrecarga do blob batem nos dois pacotes', async () => {
    expect(CRYPTO_MAX).toBe(MAX_ATTACHMENT_BYTES);
    expect(CRYPTO_META_MAX).toBe(ATTACHMENT_META_MAX_CHARS);
    const blob = await encryptAttachment(
      await generateAesKey(),
      { roomId: 'r', attachmentKey: 'k' },
      bytes(100),
    );
    expect(blob.length - 100).toBe(ATTACHMENT_BLOB_OVERHEAD_BYTES);
  });
});

describe('43. safeFileName', () => {
  it.each([
    ['foto.png', 'foto.png'],
    ['relatório final (v2).pdf', 'relatório final (v2).pdf'],
    ['../../etc/passwd', '_._etc_passwd'],
    ['..\\..\\windows\\system32', '_._windows_system32'],
    ['a/b\\c.txt', 'a_b_c.txt'],
    ['a..b.txt', 'a.b.txt'],
    ['..', 'arquivo'],
    ['.', 'arquivo'],
    ['...oculto', 'oculto'],
    ['fim com ponto.', 'fim com ponto'],
    ['  espaços  ', 'espaços'],
    ['tab\there\nnova\u0000linha\u007f.txt', 'tab_here_nova_linha_.txt'],
    ['', 'arquivo'],
    ['   ', 'arquivo'],
    ['///', '___'],
    ['invoice\u202Egpj.exe', 'invoice_gpj.exe'],
    ['a\u200Bb\uFEFFc.txt', 'a_b_c.txt'],
    ['CON', '_CON'],
    ['nul.txt', '_nul.txt'],
    ['COM1.log', '_COM1.log'],
    ['lpt9', '_lpt9'],
    ['console.txt', 'console.txt'],
    ['a<b>c:d"e|f?g*h.txt', 'a_b_c_d_e_f_g_h.txt'],
  ])('%j vira %j', (input, expected) => {
    expect(safeFileName(input)).toBe(expected);
  });

  it('corta em 120 caracteres e mantém a extensão', () => {
    const out = safeFileName(`${'a'.repeat(300)}.pdf`);

    expect(out).toHaveLength(120);
    expect(out.endsWith('.pdf')).toBe(true);
  });

  it('conta caracteres, não unidades UTF-16 (emoji não é cortado ao meio)', () => {
    const out = safeFileName('😀'.repeat(200));

    expect([...out]).toHaveLength(120);
    expect(out).toBe('😀'.repeat(120));
  });

  it('uma extensão absurda (maior que o limite) não vira o nome inteiro', () => {
    const out = safeFileName(`x.${'e'.repeat(300)}`);

    expect([...out].length).toBeLessThanOrEqual(120);
    expect(out.length).toBeGreaterThan(0);
  });

  it('nunca devolve separador, "..", controle ou mais de 120 caracteres, para qualquer entrada', () => {
    const nasty = ['/', '\\', '..', '\u0000', '\n', 'a', '.', ' ', 'CON', '😀'];
    for (let i = 0; i < 300; i++) {
      const name = Array.from(
        { length: 12 },
        (_, j) => nasty[(i * 7 + j * 13 + (i >> 2)) % nasty.length],
      ).join('');
      const out = safeFileName(name);

      expect(hasUnsafe(out)).toBe(false);
      expect(out.length).toBeGreaterThan(0);
      expect([...out].length).toBeLessThanOrEqual(120);
    }
  });
});

describe('formatFileSize', () => {
  it.each([
    [0, '0 B'],
    [1, '1 B'],
    [1023, '1023 B'],
    [1024, '1 KB'],
    [1536, '1,5 KB'],
    [1024 * 1024, '1 MB'],
    [Math.round(2.34 * 1024 * 1024), '2,3 MB'],
    [100 * 1024 * 1024, '100 MB'],
    [1024 ** 3, '1 GB'],
  ])('%i bytes → %s', (n, label) => {
    expect(formatFileSize(n)).toBe(label);
  });
});

describe('uploadAttachment', () => {
  it('34. pede o put com o tamanho do blob (arquivo + 28), cifra com a chave emitida e faz o PUT', async () => {
    const storage = fakeStorage();
    const file = bytes(1000);

    const result = await uploadAttachment(storage, ROOM, file);

    expect(result.ok).toBe(true);
    expect(storage.presign).toHaveBeenCalledWith({ op: 'put', roomId: ROOM, size: 1028 });
    const [sentTarget, blob] = storage.put.mock.calls[0] ?? [];
    expect(sentTarget).toEqual(target());
    expect(blob).toHaveLength(1028);
    if (result.ok) {
      expect(result.upload.attachmentKey).toBe(KEY);
      const back = await decryptAttachment(
        result.upload.fileKey,
        { roomId: ROOM, attachmentKey: KEY },
        blob as Uint8Array<ArrayBuffer>,
      );
      expect(back).toEqual(file);
    }
  });

  it('o arquivo claro não vai para a rede: só o blob cifrado', async () => {
    const storage = fakeStorage();
    const file = new TextEncoder().encode('conteudo-secreto-muito-especifico');

    await uploadAttachment(storage, ROOM, file);

    const blob = storage.put.mock.calls[0]?.[1] as Uint8Array;
    expect(new TextDecoder().decode(blob)).not.toContain('secreto');
  });

  it('uma FileKey nova a cada envio', async () => {
    const storage = fakeStorage();
    const [a, b] = [
      await uploadAttachment(storage, ROOM, bytes(10)),
      await uploadAttachment(storage, ROOM, bytes(10)),
    ];

    const [blobA, blobB] = storage.put.mock.calls.map((c) => c[1] as Uint8Array);
    expect(a.ok && b.ok).toBe(true);
    expect(blobA?.slice(0, 12)).not.toEqual(blobB?.slice(0, 12));
    if (a.ok && b.ok) {
      await expect(
        decryptAttachment(
          b.upload.fileKey,
          { roomId: ROOM, attachmentKey: KEY },
          blobA as Uint8Array<ArrayBuffer>,
        ),
      ).rejects.toThrow();
    }
  });

  it('33. um arquivo acima do máximo: recusa sem cifrar nem ir à rede', async () => {
    const storage = fakeStorage();
    const big = { length: MAX_ATTACHMENT_BYTES + 1 } as Uint8Array<ArrayBuffer>;

    const result = await uploadAttachment(storage, ROOM, big);

    expect(result).toEqual({ ok: false, error: 'arquivo grande demais (máx. 100 MB).' });
    expect(storage.presign).not.toHaveBeenCalled();
  });

  it('o máximo exato (100 MiB) é aceito: o blob de 100 MiB + 28 passa no presign', async () => {
    const storage = fakeStorage();

    await uploadAttachment(storage, ROOM, new Uint8Array(MAX_ATTACHMENT_BYTES));

    expect(storage.presign).toHaveBeenCalledWith({
      op: 'put',
      roomId: ROOM,
      size: MAX_ATTACHMENT_BYTES + ATTACHMENT_BLOB_OVERHEAD_BYTES,
    });
  });

  it.each([
    [403, 'NOT_FRIENDS', /amigos/],
    [404, 'NOT_FOUND', /sala/],
    [429, 'RATE_LIMITED', /espere/],
    [null, undefined, /tente de novo/],
  ])(
    '35. presign falha (%s): erro na voz da marca e nada é enviado',
    async (status, code, text) => {
      const storage = fakeStorage({
        presign: vi.fn(() =>
          Promise.resolve({ ok: false as const, status, ...(code ? { code } : {}) }),
        ),
      });

      const result = await uploadAttachment(storage, ROOM, bytes(10));

      expect(result.ok).toBe(false);
      expect(result.ok ? '' : result.error).toMatch(text);
      expect(storage.put).not.toHaveBeenCalled();
    },
  );

  it('35. presign sem corpo (resposta fora do contrato): falha', async () => {
    const storage = fakeStorage({ presign: vi.fn(() => ok(null)) });

    expect((await uploadAttachment(storage, ROOM, bytes(10))).ok).toBe(false);
    expect(storage.put).not.toHaveBeenCalled();
  });

  it('36. o PUT falha: erro, e nada de chave de upload', async () => {
    const storage = fakeStorage({ put: vi.fn(() => Promise.resolve(false)) });

    const result = await uploadAttachment(storage, ROOM, bytes(10));

    expect(result).toEqual({
      ok: false,
      error: 'não foi possível enviar o arquivo. tente de novo.',
    });
  });
});

describe('downloadAttachment', () => {
  async function fixture(plain = bytes(500), over: { size?: number; name?: string } = {}) {
    const fileKey = await generateAesKey();
    const blob = await encryptAttachment(fileKey, { roomId: ROOM, attachmentKey: KEY }, plain);
    const ref = {
      roomId: ROOM,
      attachmentKey: KEY,
      fileKey,
      name: over.name ?? 'foto.png',
      mime: 'image/png',
      size: over.size ?? plain.length,
    };
    return { blob, ref, plain };
  }
  const served = (blob: Uint8Array<ArrayBuffer>) =>
    vi.fn<StorageApi['get']>(() => Promise.resolve({ status: 200, bytes: blob }));

  it('40. pede o get, baixa, decifra, confere o tamanho e devolve nome, tipo e bytes', async () => {
    const { blob, ref, plain } = await fixture();
    const storage = fakeStorage({ get: served(blob) });

    const result = await downloadAttachment(storage, ref);

    expect(result).toEqual({
      ok: true,
      file: { name: 'foto.png', mime: 'image/png', bytes: plain },
    });
    expect(storage.presign).toHaveBeenCalledWith({ op: 'get', roomId: ROOM, key: KEY });
    expect(storage.get).toHaveBeenCalledWith(target().url);
  });

  it('43. o nome sai já saneado (nunca um caminho)', async () => {
    const { blob, ref } = await fixture(bytes(10), { name: '../../etc/passwd' });
    const storage = fakeStorage({ get: served(blob) });

    const result = await downloadAttachment(storage, ref);

    expect(result.ok && result.file.name).toBe('_._etc_passwd');
  });

  it('um arquivo vazio (0 byte) volta vazio', async () => {
    const { blob, ref } = await fixture(new Uint8Array(0));
    const storage = fakeStorage({ get: served(blob) });

    const result = await downloadAttachment(storage, ref);

    expect(result.ok && result.file.bytes).toHaveLength(0);
  });

  it.each([
    ['adulterado', (b: Uint8Array<ArrayBuffer>) => b.map((v, i) => (i === 30 ? v ^ 1 : v))],
    ['truncado', (b: Uint8Array<ArrayBuffer>) => b.slice(0, b.length - 5)],
    ['vazio', () => new Uint8Array(0)],
  ])('41. blob %s: "arquivo corrompido" e nenhum byte', async (_n, mutate) => {
    const { blob, ref } = await fixture();
    const storage = fakeStorage({ get: served(mutate(blob) as Uint8Array<ArrayBuffer>) });

    const result = await downloadAttachment(storage, ref);

    expect(result).toEqual({ ok: false, error: 'arquivo corrompido.' });
  });

  it('41. o tamanho dos metadados não confere com o decifrado: corrompido', async () => {
    const { blob, ref } = await fixture(bytes(500), { size: 499 });
    const storage = fakeStorage({ get: served(blob) });

    expect(await downloadAttachment(storage, ref)).toEqual({
      ok: false,
      error: 'arquivo corrompido.',
    });
  });

  it('41. um blob de outro objeto (AAD) não abre, mesmo com a FileKey certa', async () => {
    const { ref } = await fixture();
    const other = await encryptAttachment(
      ref.fileKey,
      { roomId: ROOM, attachmentKey: `rooms/${ROOM}/outro` },
      bytes(500),
    );
    const storage = fakeStorage({ get: served(other) });

    expect((await downloadAttachment(storage, ref)).ok).toBe(false);
  });

  it('42. 403 do bucket (URL expirada): pede um get novo e tenta UMA vez', async () => {
    const { blob, ref, plain } = await fixture();
    const get = vi
      .fn<StorageApi['get']>()
      .mockResolvedValueOnce({ status: 403, bytes: null })
      .mockResolvedValueOnce({ status: 200, bytes: blob });
    const storage = fakeStorage({ get });

    const result = await downloadAttachment(storage, ref);

    expect(result.ok && result.file.bytes).toEqual(plain);
    expect(storage.presign).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('42. 403 de novo: desiste (nada de laço)', async () => {
    const { ref } = await fixture();
    const get = vi.fn<StorageApi['get']>(() => Promise.resolve({ status: 403, bytes: null }));
    const storage = fakeStorage({ get });

    const result = await downloadAttachment(storage, ref);

    expect(result.ok).toBe(false);
    expect(get).toHaveBeenCalledTimes(2);
    expect(storage.presign).toHaveBeenCalledTimes(2);
  });

  it.each([404, 500, null])('GET com status %s: falha sem tentar de novo', async (status) => {
    const { ref } = await fixture();
    const get = vi.fn<StorageApi['get']>(() => Promise.resolve({ status, bytes: null }));
    const storage = fakeStorage({ get });

    const result = await downloadAttachment(storage, ref);

    expect(result).toEqual({ ok: false, error: 'não foi possível baixar. tente de novo.' });
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('presign get falha (404): "não está mais disponível"; (403): amigos', async () => {
    const { ref } = await fixture();
    const fail = (status: number, code: string) =>
      fakeStorage({ presign: vi.fn(() => Promise.resolve({ ok: false as const, status, code })) });

    const gone = await downloadAttachment(fail(404, 'NOT_FOUND'), ref);
    const friends = await downloadAttachment(fail(403, 'NOT_FRIENDS'), ref);

    expect(gone.ok ? '' : gone.error).toMatch(/não está mais disponível/);
    expect(friends.ok ? '' : friends.error).toMatch(/amigos/);
  });

  it('presign get sem corpo (resposta fora do contrato): falha sem GET', async () => {
    const { ref } = await fixture();
    const storage = fakeStorage({ presign: vi.fn(() => ok(null)) });

    const result = await downloadAttachment(storage, ref);

    expect(result).toEqual({ ok: false, error: 'não foi possível baixar. tente de novo.' });
    expect(storage.get).not.toHaveBeenCalled();
  });

  it('o segundo presign falhando (depois do 403) também falha, sem GET extra', async () => {
    const { ref } = await fixture();
    const presign = vi
      .fn<StorageApi['presign']>()
      .mockResolvedValueOnce({ ok: true, data: target() })
      .mockResolvedValueOnce({ ok: false, status: 429, code: 'RATE_LIMITED' });
    const get = vi.fn<StorageApi['get']>(() => Promise.resolve({ status: 403, bytes: null }));

    const result = await downloadAttachment(fakeStorage({ presign, get }), ref);

    expect(result.ok).toBe(false);
    expect(get).toHaveBeenCalledTimes(1);
  });
});
