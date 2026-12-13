import { describe, expect, it } from 'vitest';
import { decryptBytes, encryptBytes, exportAesKey, generateAesKey } from '../src/aes-gcm';
import {
  ATTACHMENT_META_MAX_CHARS,
  decryptAttachment,
  decryptAttachmentMeta,
  encryptAttachment,
  encryptAttachmentMeta,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_NAME_CHARS,
} from '../src/attachment-crypto';
import { fromBase64, toBase64, utf8Decode, utf8Encode } from '../src/encoding';

/** Spec `anexos.md`, linhas 27 a 32: blob com a FileKey e metadados com a RoomKey, ambos com AAD. */
const blobCtx = { roomId: 'room-1', attachmentKey: 'rooms/room-1/file-1' };
const metaCtx = { ...blobCtx, keyVersion: 1, senderId: 'user-ana' };
const bytes = (n: number) => new Uint8Array(n).map((_, i) => i % 251);
const meta = async (over: Record<string, unknown> = {}) => ({
  name: 'foto.png',
  mime: 'image/png',
  size: 1234,
  fileKey: await generateAesKey(),
  ...over,
});

describe('encryptAttachment / decryptAttachment', () => {
  it.each([0, 1, 1000, 1024 * 1024])(
    '27. %i bytes voltam idênticos; o blob é iv ‖ ct',
    async (n) => {
      const key = await generateAesKey();
      const plain = bytes(n);

      const blob = await encryptAttachment(key, blobCtx, plain);

      expect(blob).toHaveLength(12 + n + 16);
      expect(await decryptAttachment(key, blobCtx, blob)).toEqual(plain);
    },
  );

  it('27. o IV é novo a cada chamada e o conteúdo não aparece no blob', async () => {
    const key = await generateAesKey();
    const plain = utf8Encode('conteudo-secreto-muito-especifico');

    const a = await encryptAttachment(key, blobCtx, plain);
    const b = await encryptAttachment(key, blobCtx, plain);

    expect(a.slice(0, 12)).not.toEqual(b.slice(0, 12));
    expect(utf8Decode(a)).not.toContain('secreto');
  });

  it.each([
    ['outra sala', { ...blobCtx, roomId: 'room-2' }],
    ['outra chave de objeto', { ...blobCtx, attachmentKey: 'rooms/room-1/file-2' }],
  ])('28. abrir com %s falha (AAD)', async (_n, other) => {
    const key = await generateAesKey();
    const blob = await encryptAttachment(key, blobCtx, bytes(64));

    await expect(decryptAttachment(key, other, blob)).rejects.toThrow();
  });

  it('28. abrir com outra FileKey falha', async () => {
    const blob = await encryptAttachment(await generateAesKey(), blobCtx, bytes(64));

    await expect(decryptAttachment(await generateAesKey(), blobCtx, blob)).rejects.toThrow();
  });

  it('28. o AAD é exatamente myrooms:file:v1:<sala>:<chave do objeto>', async () => {
    const key = await generateAesKey();
    const blob = await encryptAttachment(key, blobCtx, utf8Encode('oi'));

    const plain = await decryptBytes(
      key,
      blob.slice(0, 12),
      blob.slice(12),
      utf8Encode('myrooms:file:v1:room-1:rooms/room-1/file-1'),
    );

    expect(utf8Decode(plain)).toBe('oi');
  });

  it.each([
    ['um byte do IV', 3],
    ['um byte do conteúdo', 20],
    ['o último byte (a tag)', -1],
  ])('29. adulterar %s falha sem devolver nada', async (_n, at) => {
    const key = await generateAesKey();
    const blob = await encryptAttachment(key, blobCtx, bytes(100));
    const i = at < 0 ? blob.length + at : at;
    blob[i] = (blob[i] ?? 0) ^ 1;

    await expect(decryptAttachment(key, blobCtx, blob)).rejects.toThrow();
  });

  it.each([
    ['truncado em 1 byte', (b: Uint8Array) => b.slice(0, b.length - 1)],
    ['sem o primeiro byte', (b: Uint8Array) => b.slice(1)],
    ['menor que o IV', (b: Uint8Array) => b.slice(0, 5)],
    ['só o IV (sem a tag)', (b: Uint8Array) => b.slice(0, 12)],
    ['vazio', () => new Uint8Array(0)],
  ])('29. blob %s falha', async (_n, cut) => {
    const key = await generateAesKey();
    const blob = await encryptAttachment(key, blobCtx, bytes(100));

    await expect(
      decryptAttachment(key, blobCtx, cut(blob) as Uint8Array<ArrayBuffer>),
    ).rejects.toThrow();
  });

  it('31. mais que o máximo (100 MiB): erro antes de cifrar', async () => {
    const key = await generateAesKey();

    await expect(
      encryptAttachment(key, blobCtx, new Uint8Array(MAX_ATTACHMENT_BYTES + 1)),
    ).rejects.toThrow(/grande|100/i);
  });
});

describe('encryptAttachmentMeta / decryptAttachmentMeta', () => {
  it('30. devolve os mesmos campos e a FileKey recuperada abre o blob', async () => {
    const roomKey = await generateAesKey();
    const m = await meta();
    const blob = await encryptAttachment(m.fileKey, blobCtx, bytes(500));

    const back = await decryptAttachmentMeta(
      roomKey,
      metaCtx,
      await encryptAttachmentMeta(roomKey, metaCtx, m),
    );

    expect(back).toMatchObject({ name: 'foto.png', mime: 'image/png', size: 1234 });
    expect(await decryptAttachment(back.fileKey, blobCtx, blob)).toEqual(bytes(500));
  });

  it('30. é um Base64 só (iv ‖ ct), com IV novo a cada chamada, sem o nome à vista', async () => {
    const roomKey = await generateAesKey();
    const m = await meta({ name: 'declaracao-secreta.pdf' });

    const a = await encryptAttachmentMeta(roomKey, metaCtx, m);
    const b = await encryptAttachmentMeta(roomKey, metaCtx, m);

    expect(fromBase64(a).length).toBeGreaterThan(12 + 16);
    expect(fromBase64(a).slice(0, 12)).not.toEqual(fromBase64(b).slice(0, 12));
    expect(utf8Decode(fromBase64(a))).not.toContain('secreta');
  });

  it.each([
    ['outra sala', { ...metaCtx, roomId: 'room-2' }],
    ['outra versão', { ...metaCtx, keyVersion: 2 }],
    ['outro remetente', { ...metaCtx, senderId: 'user-bia' }],
    ['outra chave de objeto', { ...metaCtx, attachmentKey: 'rooms/room-1/file-2' }],
  ])('30. abrir com %s falha (AAD)', async (_n, other) => {
    const roomKey = await generateAesKey();
    const encoded = await encryptAttachmentMeta(roomKey, metaCtx, await meta());

    await expect(decryptAttachmentMeta(roomKey, other, encoded)).rejects.toThrow();
  });

  it('30. abrir com outra RoomKey, ou adulterado, falha', async () => {
    const roomKey = await generateAesKey();
    const encoded = await encryptAttachmentMeta(roomKey, metaCtx, await meta());
    const tampered = fromBase64(encoded);
    tampered[20] = (tampered[20] ?? 0) ^ 1;

    await expect(decryptAttachmentMeta(await generateAesKey(), metaCtx, encoded)).rejects.toThrow();
    await expect(decryptAttachmentMeta(roomKey, metaCtx, toBase64(tampered))).rejects.toThrow();
  });

  it('30. o AAD é exatamente myrooms:att-meta:v1:<sala>:<versão>:<remetente>:<chave do objeto>', async () => {
    const roomKey = await generateAesKey();
    const encoded = await encryptAttachmentMeta(roomKey, metaCtx, await meta());
    const raw = fromBase64(encoded);

    const plain = await decryptBytes(
      roomKey,
      raw.slice(0, 12),
      raw.slice(12),
      utf8Encode('myrooms:att-meta:v1:room-1:1:user-ana:rooms/room-1/file-1'),
    );

    expect(JSON.parse(utf8Decode(plain))).toMatchObject({ v: 1, name: 'foto.png', size: 1234 });
  });

  it('31. o nome conta caracteres, não bytes: 255 emojis cabem nos 2 KB', async () => {
    const roomKey = await generateAesKey();
    const name = '😀'.repeat(MAX_ATTACHMENT_NAME_CHARS);

    const encoded = await encryptAttachmentMeta(roomKey, metaCtx, await meta({ name }));

    expect(encoded.length).toBeLessThanOrEqual(ATTACHMENT_META_MAX_CHARS);
    expect((await decryptAttachmentMeta(roomKey, metaCtx, encoded)).name).toBe(name);
  });

  it.each([
    ['nome com mais de 255 caracteres', { name: 'a'.repeat(256) }],
    ['nome vazio', { name: '' }],
    ['tipo com mais de 255 caracteres', { mime: 'a'.repeat(256) }],
    ['tamanho negativo', { size: -1 }],
    ['tamanho fracionário', { size: 1.5 }],
    ['tamanho acima de 100 MiB', { size: MAX_ATTACHMENT_BYTES + 1 }],
    ['tamanho NaN', { size: Number.NaN }],
  ])('31. %s: erro antes de cifrar', async (_n, over) => {
    const roomKey = await generateAesKey();

    await expect(encryptAttachmentMeta(roomKey, metaCtx, await meta(over))).rejects.toThrow();
  });

  it('31. tamanho 0 (arquivo vazio) e o máximo exato são válidos', async () => {
    const roomKey = await generateAesKey();

    for (const size of [0, MAX_ATTACHMENT_BYTES]) {
      const encoded = await encryptAttachmentMeta(roomKey, metaCtx, await meta({ size }));
      expect((await decryptAttachmentMeta(roomKey, metaCtx, encoded)).size).toBe(size);
    }
  });

  it('31. metadados que passariam de 2 KB cifrados (nome cheio de caracteres de controle): erro', async () => {
    const roomKey = await generateAesKey();
    const name = '\u0001'.repeat(MAX_ATTACHMENT_NAME_CHARS);

    await expect(encryptAttachmentMeta(roomKey, metaCtx, await meta({ name }))).rejects.toThrow(
      /2048|grande/i,
    );
  });

  it('31. uma FileKey que não é exportável: erro (não cifra sem poder guardar a chave)', async () => {
    const roomKey = await generateAesKey();

    await expect(
      encryptAttachmentMeta(roomKey, metaCtx, await meta({ fileKey: await generateAesKey(false) })),
    ).rejects.toThrow();
  });

  it('32. um corpo com a forma errada, mesmo bem autenticado, é recusado', async () => {
    const roomKey = await generateAesKey();
    const goodKey = toBase64(await exportAesKey(await generateAesKey()));
    const good = { v: 1, name: 'a.txt', mime: 'text/plain', size: 3, fileKey: goodKey };
    const bodies: [string, unknown][] = [
      ['v desconhecido', { ...good, v: 2 }],
      ['sem v', { ...good, v: undefined }],
      ['sem nome', { ...good, name: undefined }],
      ['nome vazio', { ...good, name: '' }],
      ['nome longo demais', { ...good, name: 'a'.repeat(256) }],
      ['tipo que não é texto', { ...good, mime: 5 }],
      ['tamanho em texto', { ...good, size: '3' }],
      ['tamanho negativo', { ...good, size: -3 }],
      ['tamanho acima do máximo', { ...good, size: MAX_ATTACHMENT_BYTES + 1 }],
      ['sem a FileKey', { ...good, fileKey: undefined }],
      ['FileKey que não é Base64', { ...good, fileKey: '***' }],
      ['FileKey de tamanho errado', { ...good, fileKey: toBase64(bytes(16)) }],
      ['um array', [good]],
      ['uma string', 'só texto'],
      ['null', null],
    ];

    for (const [name, body] of [...bodies, ['não é JSON', undefined] as [string, unknown]]) {
      const text = name === 'não é JSON' ? 'isto não é json' : JSON.stringify(body);
      const { iv, ciphertext } = await encryptBytes(
        roomKey,
        utf8Encode(text),
        utf8Encode('myrooms:att-meta:v1:room-1:1:user-ana:rooms/room-1/file-1'),
      );
      const encoded = toBase64(new Uint8Array([...iv, ...ciphertext]));

      await expect(decryptAttachmentMeta(roomKey, metaCtx, encoded), name).rejects.toThrow();
    }
  });

  it('32. o corpo válido, montado à mão, abre (o teste acima falha por causa da forma, não do AAD)', async () => {
    const roomKey = await generateAesKey();
    const goodKey = toBase64(await exportAesKey(await generateAesKey()));
    const { iv, ciphertext } = await encryptBytes(
      roomKey,
      utf8Encode(
        JSON.stringify({ v: 1, name: 'a.txt', mime: 'text/plain', size: 3, fileKey: goodKey }),
      ),
      utf8Encode('myrooms:att-meta:v1:room-1:1:user-ana:rooms/room-1/file-1'),
    );
    const encoded = toBase64(new Uint8Array([...iv, ...ciphertext]));

    expect(await decryptAttachmentMeta(roomKey, metaCtx, encoded)).toMatchObject({
      name: 'a.txt',
      size: 3,
    });
  });

  it('um blob menor que IV + tag, como metadados, é recusado', async () => {
    const roomKey = await generateAesKey();

    await expect(decryptAttachmentMeta(roomKey, metaCtx, toBase64(bytes(10)))).rejects.toThrow();
    await expect(decryptAttachmentMeta(roomKey, metaCtx, '')).rejects.toThrow();
  });
});
