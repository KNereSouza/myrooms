import { decryptBytes, type EncryptedPayload, encryptBytes } from './aes-gcm';
import { fromBase64, toBase64, utf8Decode, utf8Encode } from './encoding';

/** Texto de uma mensagem: até 4.000 caracteres (pontos de código), conferido antes de cifrar. */
export const MAX_MESSAGE_CHARS = 4000;

/** Onde a mensagem vive. Entra no AAD: mover para outra sala, versão ou remetente quebra a tag. */
export interface MessageContext {
  roomId: string;
  keyVersion: number;
  senderId: string;
}

const messageAad = ({ roomId, keyVersion, senderId }: MessageContext) =>
  utf8Encode(`myrooms:msg:v1:${roomId}:${keyVersion}:${senderId}`);

/**
 * Cifra uma mensagem com a RoomKey da versão: AES-256-GCM, IV novo de 12 bytes, AAD de roteamento.
 * O texto claro é `{"text": "..."}` (JSON, para ganhar campos nas próximas fases).
 */
export async function encryptMessage(
  roomKey: CryptoKey,
  context: MessageContext,
  text: string,
): Promise<EncryptedPayload> {
  if ([...text].length > MAX_MESSAGE_CHARS) {
    throw new Error(`Mensagem longa demais: no máximo ${MAX_MESSAGE_CHARS} caracteres`);
  }
  const { iv, ciphertext } = await encryptBytes(
    roomKey,
    utf8Encode(JSON.stringify({ text })),
    messageAad(context),
  );
  return { iv: toBase64(iv), ciphertext: toBase64(ciphertext) };
}

/**
 * Inverso de `encryptMessage`. Lança se a chave, o contexto (sala, versão, remetente) ou os bytes não
 * conferem, ou se o corpo não é `{ text: string }`: nunca devolve texto parcial.
 */
export async function decryptMessage(
  roomKey: CryptoKey,
  context: MessageContext,
  payload: EncryptedPayload,
): Promise<string> {
  const plain = await decryptBytes(
    roomKey,
    fromBase64(payload.iv),
    fromBase64(payload.ciphertext),
    messageAad(context),
  );
  const body: unknown = JSON.parse(utf8Decode(plain));
  if (
    typeof body !== 'object' ||
    body === null ||
    !('text' in body) ||
    typeof body.text !== 'string'
  ) {
    throw new Error('Corpo de mensagem inválido');
  }
  return body.text;
}
