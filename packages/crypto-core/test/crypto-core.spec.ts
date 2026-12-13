import { describe, expect, it } from 'vitest';
import {
  createIdentityBundle,
  DEFAULT_KDF_PARAMS,
  decryptBytes,
  decryptPrivateKey,
  decryptText,
  deriveKeyFromPassphrase,
  encryptBytes,
  encryptPrivateKey,
  encryptText,
  exportPublicKey,
  fromBase64,
  generateAesKey,
  generateIdentityKeyPair,
  generatePassphrase,
  generateSalt,
  importPublicKey,
  type KdfParams,
  LEGACY_PBKDF2_ITERATIONS,
  openRoomKey,
  PASSPHRASE_WORDLIST,
  parseKdfParams,
  sealRoomKey,
  serializeKdfParams,
  toBase64,
  unlockIdentity,
  validateKeyUpload,
  validatePassphrase,
  validatePassphrasePair,
} from '../src/index';

// Iterações reduzidas apenas nos testes para mantê-los rápidos (o padrão real é 600.000).
const FAST: KdfParams = { algorithm: 'pbkdf2-sha256', iterations: 1_000 };
const PHRASE = 'cadeira-nuvem-tropa-ferro';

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

describe('frase-senha (PBKDF2) + chave privada', () => {
  it('ciclo completo: gerar identidade, trancar com a frase, recuperar em outro dispositivo', async () => {
    const salt = generateSalt();
    const kek = await deriveKeyFromPassphrase(PHRASE, salt, FAST);
    const identity = await generateIdentityKeyPair();
    const encrypted = await encryptPrivateKey(identity.privateKey, kek);

    const kekOther = await deriveKeyFromPassphrase(PHRASE, salt, FAST);
    const recovered = await decryptPrivateKey(encrypted, kekOther);
    expect(recovered.type).toBe('private');
    expect(recovered.extractable).toBe(false);
  });

  it('frase errada não decifra a chave privada', async () => {
    const salt = generateSalt();
    const identity = await generateIdentityKeyPair();
    const encrypted = await encryptPrivateKey(
      identity.privateKey,
      await deriveKeyFromPassphrase(PHRASE, salt, FAST),
    );
    const wrong = await deriveKeyFromPassphrase(`${PHRASE}x`, salt, FAST);
    await expect(decryptPrivateKey(encrypted, wrong)).rejects.toThrow();
  });

  it('recusa frase vazia e salt curto', async () => {
    await expect(deriveKeyFromPassphrase('', generateSalt(), FAST)).rejects.toThrow();
    await expect(deriveKeyFromPassphrase(PHRASE, new Uint8Array(8), FAST)).rejects.toThrow();
  });

  it('padrão de cofres novos é 600.000 iterações', () => {
    expect(DEFAULT_KDF_PARAMS.iterations).toBe(600_000);
  });
});

describe('parâmetros do KDF (users.key_params)', () => {
  it('ida e volta do formato gravado', () => {
    expect(serializeKdfParams(DEFAULT_KDF_PARAMS)).toBe('pbkdf2-sha256$600000');
    expect(parseKdfParams('pbkdf2-sha256$600000')).toEqual(DEFAULT_KDF_PARAMS);
  });

  it('nulo = cofre antigo, com 310.000 iterações', () => {
    expect(parseKdfParams(null).iterations).toBe(LEGACY_PBKDF2_ITERATIONS);
  });

  it('recusa algoritmo desconhecido e iterações fora dos limites', () => {
    expect(() => parseKdfParams('argon2id$3')).toThrow();
    expect(() => parseKdfParams('pbkdf2-sha256$1000')).toThrow();
    expect(() => parseKdfParams('pbkdf2-sha256$999999999')).toThrow();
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

describe('validação da frase-senha', () => {
  it('exige 12+ caracteres e confirmação igual', () => {
    expect(validatePassphrasePair('curta demais', 'curta demais')).toBeNull();
    expect(validatePassphrasePair('curta', 'curta')).toMatch(/pelo menos 12/);
    expect(validatePassphrasePair(PHRASE, `${PHRASE}x`)).toBe('as frases-senha não conferem');
    expect(validatePassphrasePair(PHRASE, PHRASE)).toBeNull();
  });

  it('recusa frases triviais mesmo longas', () => {
    expect(validatePassphrase('123456789012')).toMatch(/fácil demais/);
    expect(validatePassphrase('aaaaaaaaaaaaaa')).toMatch(/fácil demais/);
    expect(validatePassphrase('1234 5678 9012')).toMatch(/fácil demais/);
  });

  it('conta caracteres, não bytes (acentos)', () => {
    expect(validatePassphrase('ação coração')).toBeNull();
  });
});

describe('gerador de frase-senha', () => {
  it('lista íntegra: 2048 palavras únicas, só a-z', () => {
    expect(PASSPHRASE_WORDLIST).toHaveLength(2048);
    expect(new Set(PASSPHRASE_WORDLIST).size).toBe(2048);
    expect(PASSPHRASE_WORDLIST.every((w) => /^[a-z]+$/.test(w))).toBe(true);
  });

  it('gera 6 palavras da lista, separadas por hífen, e passa na validação', () => {
    const phrase = generatePassphrase();
    const words = phrase.split('-');
    expect(words).toHaveLength(6);
    for (const w of words) {
      expect(PASSPHRASE_WORDLIST).toContain(w);
    }
    expect(validatePassphrase(phrase)).toBeNull();
  });

  it('não repete frases e cobre a lista de forma espalhada', () => {
    const seen = new Set<string>();
    const firsts = new Set<string>();
    for (let i = 0; i < 400; i++) {
      const p = generatePassphrase();
      seen.add(p);
      firsts.add(p.split('-')[0] ?? '');
    }
    expect(seen.size).toBe(400);
    // 400 sorteios em 2048 palavras: esperado ~362 distintas; muito menos indicaria viés.
    expect(firsts.size).toBeGreaterThan(300);
  });
});

describe('createIdentityBundle + unlockIdentity', () => {
  // Iterações reais: o servidor e o `unlockIdentity` recusam cofres abaixo do mínimo.
  it('outro dispositivo desbloqueia o cofre com a mesma frase-senha', async () => {
    const bundle = await createIdentityBundle(PHRASE);
    expect(bundle.upload.keyParams).toBe('pbkdf2-sha256$600000');
    const recovered = await unlockIdentity(PHRASE, {
      encryptedPrivateKey: bundle.upload.encryptedPrivateKey,
      keySalt: bundle.upload.keySalt,
      keyParams: bundle.upload.keyParams,
    });
    expect(recovered.type).toBe('private');
  });

  it('frase errada não desbloqueia', async () => {
    const bundle = await createIdentityBundle(PHRASE);
    await expect(unlockIdentity('outra-frase-qualquer', { ...bundle.upload })).rejects.toThrow();
  });

  it('cofre antigo (sem key_params) ainda desbloqueia com 310.000 iterações', async () => {
    const legacy = await createIdentityBundle(PHRASE, {
      algorithm: 'pbkdf2-sha256',
      iterations: LEGACY_PBKDF2_ITERATIONS,
    });
    const recovered = await unlockIdentity(PHRASE, { ...legacy.upload, keyParams: null });
    expect(recovered.type).toBe('private');
  });
});

describe('validateKeyUpload (mesma regra no servidor e no cliente)', () => {
  it('aceita o que createIdentityBundle produz', async () => {
    const bundle = await createIdentityBundle(PHRASE);
    expect(await validateKeyUpload(bundle.upload)).toBeNull();
  });

  it('recusa custo baixo, salt curto, cofre absurdo e chave pública inválida', async () => {
    const { upload } = await createIdentityBundle(PHRASE);
    expect(await validateKeyUpload({ ...upload, keyParams: 'pbkdf2-sha256$310000' })).toMatch(
      /600000/,
    );
    expect(await validateKeyUpload({ ...upload, keyParams: 'scrypt$1' })).toMatch(/KDF/);
    expect(await validateKeyUpload({ ...upload, keySalt: toBase64(new Uint8Array(8)) })).toMatch(
      /salt/,
    );
    expect(
      await validateKeyUpload({ ...upload, encryptedPrivateKey: toBase64(new Uint8Array(4)) }),
    ).toMatch(/cofre/);
    expect(await validateKeyUpload({ ...upload, publicKey: toBase64(new Uint8Array(91)) })).toMatch(
      /chave pública/,
    );
  });
});
