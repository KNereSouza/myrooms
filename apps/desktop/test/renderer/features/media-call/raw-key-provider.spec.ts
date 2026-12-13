import { KeyProviderEvent } from 'livekit-client';
import { describe, expect, it } from 'vitest';
import { createRawKeyProvider } from '../../../../renderer/src/features/media-call/raw-key-provider';

/**
 * Interoperabilidade desktop ↔ celular: o WebRTC nativo (celular) deriva a chave de mídia com
 * PBKDF2 sobre os bytes da chave; o `setKey(ArrayBuffer)` do `livekit-client` usaria HKDF e as duas
 * pontas se veriam como `sem chave`. O desktop precisa entregar o material em PBKDF2.
 */
describe('createRawKeyProvider', () => {
  const bytes = () => new Uint8Array(32).fill(7).buffer;
  const setup = () => {
    const received: CryptoKey[] = [];
    const provider = createRawKeyProvider((material) => received.push(material));
    return { provider, received };
  };

  it('entrega o material da chave como PBKDF2 (a derivação do celular), não HKDF', async () => {
    const { provider, received } = setup();

    await provider.setRawKey(bytes());

    expect(received).toHaveLength(1);
    expect(received[0]?.algorithm.name).toBe('PBKDF2');
  });

  it('o material não é exportável e só serve para derivar', async () => {
    const { provider, received } = setup();

    await provider.setRawKey(bytes());

    expect(received[0]?.extractable).toBe(false);
    expect(received[0]?.usages.sort()).toEqual(['deriveBits', 'deriveKey']);
  });

  it('é o mesmo material que o `livekit-client` cria para uma senha com esses bytes', async () => {
    const { createKeyMaterialFromString } = await import('livekit-client');
    const text = 'abcdefghijklmnopqrstuvwxyz012345';
    const { provider, received } = setup();

    await provider.setRawKey(new TextEncoder().encode(text).buffer as ArrayBuffer);
    const reference = await createKeyMaterialFromString(text);

    expect(received[0]?.algorithm).toEqual(reference.algorithm);
    expect(received[0]?.usages).toEqual(reference.usages);
  });

  it('o material chega ao provedor: ele avisa a sala (o worker) com a chave nova', async () => {
    const { provider } = setup();
    const keys: { key: CryptoKey }[] = [];
    provider.on(KeyProviderEvent.SetKey, (event) => keys.push(event));

    await provider.setRawKey(bytes());

    expect(keys).toHaveLength(1);
    expect(keys[0]?.key.algorithm.name).toBe('PBKDF2');
  });
});
