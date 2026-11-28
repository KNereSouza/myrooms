import { describe, expect, it } from 'vitest';
import {
  createIdentityBundle,
  decryptBytes,
  decryptPrivateKey,
  decryptText,
  deriveKeyFromPin,
  encryptBytes,
  encryptPrivateKey,
  encryptText,
  exportPublicKey,
  fromBase64,
  generateAesKey,
  generateIdentityKeyPair,
  generateSalt,
  importPublicKey,
  openRoomKey,
  sealRoomKey,
  toBase64,
  validatePin,
  validatePinPair,
} from './index';

// Iterações reduzidas apenas nos testes para mantê-los rápidos.
const FAST_ITERATIONS = 1_000;

describe('encoding', () => {
  it('base64 roundtrip preserva bytes', () => {
    const bytes = new Uint8Array(70_000).map((_, i) => i % 256);
    expect(fromBase64(toBase64(bytes))).toEqual(bytes);
  });
});

describe('AES-256-GCM', () => {
  it('cifra e decifra texto', async () => {
    const key = await generateAesKey();
    const payload = await encryptText(key, 'olá, myrooms 🔐');
    expect(fromBase64(payload.iv)).toHaveLength(12);
    expect(await decryptText(key, payload)).toBe('olá, myrooms 🔐');
  });

  it('usa IV diferente a cada cifragem', async () => {
    const key = await generateAesKey();
    const a = await encryptText(key, 'x');
    const b = await encryptText(key, 'x');
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it('falha com chave errada', async () => {
    const payload = await encryptText(await generateAesKey(), 'segredo');
    await expect(decryptText(await generateAesKey(), payload)).rejects.toThrow();
  });

  it('detecta adulteração do ciphertext', async () => {
    const key = await generateAesKey();
    const { iv, ciphertext } = await encryptBytes(key, new Uint8Array([1, 2, 3]));
    ciphertext[0] = (ciphertext[0] ?? 0) ^ 0xff;
    await expect(decryptBytes(key, iv, ciphertext)).rejects.toThrow();
  });
});

describe('PIN mestre (PBKDF2) + chave privada', () => {
  it('ciclo completo: gerar identidade, cifrar com PIN, recuperar em outro dispositivo', async () => {
    const salt = generateSalt();
    const kek = await deriveKeyFromPin('123456', salt, FAST_ITERATIONS);
    const identity = await generateIdentityKeyPair();
    const encrypted = await encryptPrivateKey(identity.privateKey, kek);

    const kekOther = await deriveKeyFromPin('123456', salt, FAST_ITERATIONS);
    const recovered = await decryptPrivateKey(encrypted, kekOther);
    expect(recovered.type).toBe('private');
    expect(recovered.extractable).toBe(false);
  });

  it('PIN errado não decifra a chave privada', async () => {
    const salt = generateSalt();
    const identity = await generateIdentityKeyPair();
    const encrypted = await encryptPrivateKey(
      identity.privateKey,
      await deriveKeyFromPin('123456', salt, FAST_ITERATIONS),
    );
    const wrong = await deriveKeyFromPin('654321', salt, FAST_ITERATIONS);
    await expect(decryptPrivateKey(encrypted, wrong)).rejects.toThrow();
  });

  it('rejeita PIN curto', async () => {
    await expect(deriveKeyFromPin('123', generateSalt())).rejects.toThrow();
  });
});

describe('RoomKey (ECDH P-256 + HKDF + AES-GCM)', () => {
  it('sela para o destinatário e permite decifrar mensagens', async () => {
    const alice = await generateIdentityKeyPair();
    const bob = await generateIdentityKeyPair();
    const bobPublic = await importPublicKey(await exportPublicKey(bob.publicKey));

    const roomKey = await generateAesKey();
    const envelope = await sealRoomKey(roomKey, bobPublic);
    const message = await encryptText(roomKey, 'mensagem da Alice');

    const bobRoomKey = await openRoomKey(envelope, bob.privateKey);
    expect(await decryptText(bobRoomKey, message)).toBe('mensagem da Alice');

    await expect(openRoomKey(envelope, alice.privateKey)).rejects.toThrow();
  });

  it('rejeita envelope com versão desconhecida', async () => {
    const bob = await generateIdentityKeyPair();
    const envelope = fromBase64(await sealRoomKey(await generateAesKey(), bob.publicKey));
    envelope[0] = 99;
    await expect(openRoomKey(toBase64(envelope), bob.privateKey)).rejects.toThrow(/Versão/);
  });
});

describe('validação do PIN', () => {
  it('exige tamanho mínimo e confirmação igual', () => {
    expect(validatePinPair('12345', '12345')).toMatch(/pelo menos 6/);
    expect(validatePinPair('123456', '123457')).toBe('os pins não conferem');
    expect(validatePinPair('frase secreta', 'frase secreta')).toBeNull();
  });

  it('conta caracteres, não bytes (acentos e emoji)', () => {
    expect(validatePin('ação!!')).toBeNull();
  });
});

describe('createIdentityBundle', () => {
  it('gera payload que outro dispositivo consegue abrir com o mesmo PIN', async () => {
    const bundle = await createIdentityBundle('minha frase', FAST_ITERATIONS);
    const kek = await deriveKeyFromPin(
      'minha frase',
      fromBase64(bundle.upload.keySalt),
      FAST_ITERATIONS,
    );
    const recovered = await decryptPrivateKey(bundle.upload.encryptedPrivateKey, kek);
    expect(recovered.type).toBe('private');
    expect(bundle.privateKey.type).toBe('private');
  });
});
