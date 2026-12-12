import { exportAesKey } from './aes-gcm';
import { HKDF_INFO_CALL_KEY_PREFIX } from './constants';
import { utf8Encode } from './encoding';
import { subtle } from './runtime';

/** A chave da chamada tem 256 bits (a mesma entrada do `ExternalE2EEKeyProvider`). */
export const CALL_KEY_BYTES = 32;

/** De qual sala e de qual versão da RoomKey a chave da chamada é derivada. */
export interface CallKeyContext {
  roomId: string;
  keyVersion: number;
}

/**
 * Chave de E2EE da chamada: HKDF-SHA256 da RoomKey da versão atual, sem sal e com
 * `info = myrooms:call:v1:<roomId>:<keyVersion>`. Todos os aparelhos da sala chegam nos mesmos
 * bytes sem trocar nada novo; quem não tem a versão não deriva a chave. Os bytes crus da RoomKey só
 * existem dentro da função e são zerados; **zere** também o resultado quando acabar a chamada.
 */
export async function deriveCallKey(
  roomKey: CryptoKey,
  context: CallKeyContext,
): Promise<Uint8Array<ArrayBuffer>> {
  const { roomId, keyVersion } = context;
  if (roomId === '') {
    throw new Error('roomId obrigatório para derivar a chave da chamada');
  }
  if (!Number.isSafeInteger(keyVersion) || keyVersion < 1) {
    throw new Error('keyVersion inválida: esperado um inteiro a partir de 1');
  }
  let raw: Uint8Array<ArrayBuffer>;
  try {
    raw = await exportAesKey(roomKey);
  } catch {
    throw new Error('RoomKey não exportável: não dá para derivar a chave da chamada');
  }
  try {
    const material = await subtle().importKey('raw', raw, 'HKDF', false, ['deriveBits']);
    const bits = await subtle().deriveBits(
      {
        name: 'HKDF',
        hash: 'SHA-256',
        salt: new Uint8Array(0),
        info: utf8Encode(`${HKDF_INFO_CALL_KEY_PREFIX}:${roomId}:${keyVersion}`),
      },
      material,
      CALL_KEY_BYTES * 8,
    );
    return new Uint8Array(bits);
  } finally {
    raw.fill(0);
  }
}
