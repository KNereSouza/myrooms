import { describe, expect, it } from 'vitest';
import { decryptBytes, encryptBytes, generateAesKey } from '../src/aes-gcm';
import { fromBase64, toBase64, utf8Decode, utf8Encode } from '../src/encoding';
import { decryptMessage, encryptMessage, MAX_MESSAGE_CHARS } from '../src/message-crypto';

/** Spec `salas-chat.md`, linhas 56 a 59: mensagem cifrada com a RoomKey e AAD de roteamento. */
const ctx = { roomId: 'room-1', keyVersion: 1, senderId: 'user-ana' };

describe('encryptMessage / decryptMessage', () => {
  it('56. devolve o mesmo texto e usa um IV novo a cada chamada', async () => {
    const key = await generateAesKey();

    const a = await encryptMessage(key, ctx, 'olá, mundo');
    const b = await encryptMessage(key, ctx, 'olá, mundo');

    expect(await decryptMessage(key, ctx, a)).toBe('olá, mundo');
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(fromBase64(a.iv)).toHaveLength(12);
  });

  it('o texto claro não aparece no ciphertext (formato JSON { text })', async () => {
    const key = await generateAesKey();

    const { ciphertext } = await encryptMessage(key, ctx, 'segredo-muito-especifico');

    expect(atob(ciphertext)).not.toContain('segredo');
  });

  it.each([
    ['outra sala', { ...ctx, roomId: 'room-2' }],
    ['outra versão', { ...ctx, keyVersion: 2 }],
    ['outro remetente', { ...ctx, senderId: 'user-bia' }],
  ])('57. abrir com %s falha (AAD)', async (_n, other) => {
    const key = await generateAesKey();
    const payload = await encryptMessage(key, ctx, 'oi');

    await expect(decryptMessage(key, other, payload)).rejects.toThrow();
  });

  it('58. um byte adulterado, o IV trocado ou a chave errada falham sem devolver nada', async () => {
    const key = await generateAesKey();
    const payload = await encryptMessage(key, ctx, 'oi');
    const bytes = fromBase64(payload.ciphertext);
    bytes[0] = (bytes[0] ?? 0) ^ 1;
    const other = await encryptMessage(key, ctx, 'oi');

    await expect(
      decryptMessage(key, ctx, { ...payload, ciphertext: toBase64(bytes) }),
    ).rejects.toThrow();
    await expect(decryptMessage(key, ctx, { ...payload, iv: other.iv })).rejects.toThrow();
    await expect(decryptMessage(await generateAesKey(), ctx, payload)).rejects.toThrow();
  });

  it.each([
    ['vazio', ''],
    ['acentos', 'ação, coração, ñandú'],
    ['emoji', '👩‍👩‍👧‍👦 vamos 🚀'],
    ['aspas e quebra de linha', 'ele disse "oi"\n\\n e {"text": 1}'],
    ['4.000 caracteres', 'a'.repeat(MAX_MESSAGE_CHARS)],
  ])('59. %s volta idêntico', async (_n, text) => {
    const key = await generateAesKey();

    expect(await decryptMessage(key, ctx, await encryptMessage(key, ctx, text))).toBe(text);
  });

  it('59. acima de 4.000 caracteres: erro antes de cifrar', async () => {
    const key = await generateAesKey();

    await expect(encryptMessage(key, ctx, 'a'.repeat(MAX_MESSAGE_CHARS + 1))).rejects.toThrow(
      /4000|longa/i,
    );
  });

  it('o limite conta caracteres, não bytes (um emoji vale um)', async () => {
    const key = await generateAesKey();
    const text = '😀'.repeat(MAX_MESSAGE_CHARS);

    expect(await decryptMessage(key, ctx, await encryptMessage(key, ctx, text))).toBe(text);
  });

  it('o AAD é exatamente myrooms:msg:v1:<sala>:<versão>:<remetente>', async () => {
    const key = await generateAesKey();
    const payload = await encryptMessage(key, ctx, 'oi');

    const plain = await decryptBytes(
      key,
      fromBase64(payload.iv),
      fromBase64(payload.ciphertext),
      utf8Encode('myrooms:msg:v1:room-1:1:user-ana'),
    );

    expect(JSON.parse(utf8Decode(plain))).toEqual({ text: 'oi' });
  });

  it('um corpo que não é { text: string }, mesmo bem autenticado, é recusado', async () => {
    const key = await generateAesKey();
    for (const body of ['"só uma string"', '{"text": 1}', '{}', 'não é json']) {
      const { iv, ciphertext } = await encryptBytes(
        key,
        utf8Encode(body),
        utf8Encode('myrooms:msg:v1:room-1:1:user-ana'),
      );

      await expect(
        decryptMessage(key, ctx, { iv: toBase64(iv), ciphertext: toBase64(ciphertext) }),
      ).rejects.toThrow();
    }
  });
});
