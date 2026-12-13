import { ExternalE2EEKeyProvider } from 'livekit-client';

/**
 * Provedor de chave externa que entrega o material em **PBKDF2** sobre os bytes da chave.
 *
 * O `setKey(ArrayBuffer)` do `livekit-client` usa HKDF, mas o WebRTC nativo do celular deriva a
 * chave de mídia com PBKDF2 (o `RNKeyProvider` não expõe a opção). Com derivações diferentes cada
 * ponta decifraria lixo e veria a outra como `sem chave`. O `setRawKey` cria o mesmo material que
 * `createKeyMaterialFromString` cria, mas a partir de bytes (a chave da chamada não é texto).
 */
class RawKeyProvider extends ExternalE2EEKeyProvider {
  constructor(private readonly observe?: (material: CryptoKey) => void) {
    super();
  }

  /** Grava a chave: PBKDF2 sobre os bytes, usado só para derivar (não exportável). */
  async setRawKey(key: ArrayBuffer): Promise<void> {
    const material = await crypto.subtle.importKey('raw', key, { name: 'PBKDF2' }, false, [
      'deriveBits',
      'deriveKey',
    ]);
    this.observe?.(material);
    this.onSetEncryptionKey(material);
  }
}

export type { RawKeyProvider };

/** `observe` recebe o material criado (usado só nos testes). */
export function createRawKeyProvider(observe?: (material: CryptoKey) => void): RawKeyProvider {
  return new RawKeyProvider(observe);
}
