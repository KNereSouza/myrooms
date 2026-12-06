import type { Kv } from './client';

/**
 * Janela fixa por chave no Valkey. Retorna `true` se esta chamada cabe no limite.
 * `SET ... EX NX` cria o contador já com prazo (sem janela entre criar e expirar), então uma
 * queda no meio nunca deixa uma chave eterna bloqueando o usuário.
 */
export async function withinLimit(
  kv: Kv,
  key: string,
  max: number,
  windowSeconds: number,
): Promise<boolean> {
  const redisKey = `rl:${key}`;
  await kv.set(redisKey, 0, 'EX', windowSeconds, 'NX');
  const count = await kv.incr(redisKey);
  return count <= max;
}
