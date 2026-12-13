import type { Kv } from '../../shared/kv/index';

const participantsKey = (roomId: string) => `call:${roomId}`;
const seenKey = (eventId: string) => `callevt:${eventId}`;
/** Quanto tempo o Valkey lembra os ids de evento já tratados (o LiveKit repete o que não foi confirmado). */
const SEEN_TTL_SECONDS = 600;
/** Rede de segurança: se um `room_finished` se perder, a chamada some sozinha depois deste prazo. */
const CALL_TTL_SECONDS = 24 * 3600;

/**
 * Quem está em cada chamada, no Valkey (spec `chamadas.md`, itens 12 a 20). O webhook do LiveKit é a
 * fonte da verdade; um conjunto por sala conta cada pessoa uma vez, mesmo com dois aparelhos.
 */
export function createCallState(kv: Kv) {
  const members = async (roomId: string) => (await kv.smembers(participantsKey(roomId))).sort();

  return {
    participants: members,

    async join(roomId: string, userId: string): Promise<string[]> {
      await kv.sadd(participantsKey(roomId), userId);
      await kv.expire(participantsKey(roomId), CALL_TTL_SECONDS);
      return members(roomId);
    },

    /** Tira a pessoa; o conjunto vazio deixa de existir. */
    async leave(roomId: string, userId: string): Promise<string[]> {
      await kv.srem(participantsKey(roomId), userId);
      return members(roomId);
    },

    async clear(roomId: string): Promise<void> {
      await kv.del(participantsKey(roomId));
    },

    /** `true` na primeira vez que vê o id do evento; `false` se já tinha sido tratado. */
    async firstTime(eventId: string): Promise<boolean> {
      return (await kv.set(seenKey(eventId), '1', 'EX', SEEN_TTL_SECONDS, 'NX')) === 'OK';
    },
  };
}

export type CallState = ReturnType<typeof createCallState>;
