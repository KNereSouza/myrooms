import { z } from 'zod';
import type { Kv } from '../../shared/kv/index';

/** Quanto tempo o Valkey lembra quem pediu uma chave de envio (o anexo precisa ser enviado antes). */
const UPLOAD_TTL_SECONDS = 3600;
const redisKey = (objectKey: string) => `upload:${objectKey}`;

const uploadInfoSchema = z.object({
  userId: z.string().min(1),
  roomId: z.string().min(1),
  size: z.number().int().positive(),
});
/** O que o servidor lembra de uma chave emitida: quem pediu, para qual sala e de que tamanho. */
export type UploadInfo = z.infer<typeof uploadInfoSchema>;

/**
 * Registro das chaves de envio emitidas (spec `anexos.md`, itens 8 e 22). Cada chave serve a uma
 * mensagem só: `consume` apaga. Vive no Valkey com prazo, então chave que ninguém usa some sozinha.
 */
export function createUploadRegistry(kv: Kv) {
  return {
    async record(objectKey: string, info: UploadInfo): Promise<void> {
      await kv.set(redisKey(objectKey), JSON.stringify(info), 'EX', UPLOAD_TTL_SECONDS);
    },

    /** Quem pediu a chave, ou `null` se nunca foi emitida, já foi usada ou expirou. */
    async lookup(objectKey: string): Promise<UploadInfo | null> {
      const raw = await kv.get(redisKey(objectKey));
      if (raw === null) {
        return null;
      }
      try {
        const parsed = uploadInfoSchema.safeParse(JSON.parse(raw));
        return parsed.success ? parsed.data : null;
      } catch {
        return null;
      }
    },

    async consume(objectKey: string): Promise<void> {
      await kv.del(redisKey(objectKey));
    },
  };
}

export type UploadRegistry = ReturnType<typeof createUploadRegistry>;
