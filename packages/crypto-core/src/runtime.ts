/**
 * Acesso à Web Crypto API padrão. Funciona em browsers, Electron e Node >= 20.
 * No React Native, chame `install()` do `react-native-quick-crypto` antes de usar.
 */
export function getCrypto(): Crypto {
  const c = globalThis.crypto;
  if (!c?.subtle) {
    throw new Error(
      'Web Crypto API indisponível. No React Native, instale o polyfill react-native-quick-crypto.',
    );
  }
  return c;
}

/** Atalho para `crypto.subtle` (lança se a Web Crypto não estiver disponível). */
export function subtle(): SubtleCrypto {
  return getCrypto().subtle;
}

/** Bytes aleatórios criptograficamente seguros (`crypto.getRandomValues`). */
export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return getCrypto().getRandomValues(new Uint8Array(length));
}
