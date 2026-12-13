import { type CallToken, callTokenInputSchema } from '@myrooms/shared-types';
import { AccessToken } from 'livekit-server-sdk';
import { HttpError } from '../../shared/http/index';

/** O que o serviço precisa do LiveKit: garantir que a sala existe. A rede fica atrás desta porta. */
export interface CallsLiveKit {
  ensureRoom(name: string): Promise<void>;
  /** Encerra a sala e derruba quem está nela; sala que já não existe conta como encerrada. */
  endRoom(name: string): Promise<void>;
}

export interface CallsServiceDeps {
  rooms: {
    roomFor(
      roomId: string,
      userId: string,
    ): Promise<{ room: { type: 'dm' | 'group'; keyVersion: number }; memberIds: string[] } | null>;
  };
  /** Ids dos amigos aceitos: uma DM só tem chamada enquanto a amizade existir. */
  friendIds: (userId: string) => Promise<string[]>;
  livekit: CallsLiveKit;
  /** Endereço que os clientes usam para chegar ao LiveKit. */
  url: string;
  apiKey: string;
  apiSecret: string;
  ttlSeconds: number;
  now?: () => Date;
}

const notFound = () => new HttpError(404, 'NOT_FOUND', 'não encontrado');
const unavailable = () => new HttpError(503, 'CALLS_UNAVAILABLE', 'chamadas indisponíveis agora');

/** Só o campo `roomId` está torto (id que não é UUID): trata como sala inexistente, igual a um 404. */
function onlyRoomIdIsMalformed(raw: unknown): boolean {
  if (
    typeof raw !== 'object' ||
    raw === null ||
    !('roomId' in raw) ||
    typeof raw.roomId !== 'string'
  ) {
    return false;
  }
  const probe = callTokenInputSchema.safeParse({
    ...raw,
    roomId: '00000000-0000-4000-8000-000000000000',
  });
  return probe.success;
}

/**
 * Token de entrada na chamada (spec `chamadas.md`, itens 1 a 11). O servidor autoriza (membro, versão
 * atual da chave, amizade) e assina; a mídia nunca passa por aqui e é cifrada de ponta a ponta.
 */
export function createCallsService(deps: CallsServiceDeps) {
  const { rooms, friendIds, livekit, url, apiKey, apiSecret } = deps;
  const ttl = deps.ttlSeconds;
  const now = deps.now ?? (() => new Date());

  /** Membro, amizade (DM) e versão atual da chave, nesta ordem; qualquer falha é um erro HTTP. */
  const authorize = async (userId: string, roomId: string, keyVersion: number) => {
    const found = await rooms.roomFor(roomId, userId);
    if (!found) {
      throw notFound();
    }
    if (found.room.type === 'dm') {
      const other = found.memberIds.find((id) => id !== userId);
      if (other === undefined || !(await friendIds(userId)).includes(other)) {
        throw new HttpError(403, 'NOT_FRIENDS', 'vocês não são mais amigos');
      }
    }
    if (found.room.keyVersion !== keyVersion) {
      throw new HttpError(409, 'STALE_KEY_VERSION', 'a chave da sala mudou; recarregue', {
        currentKeyVersion: found.room.keyVersion,
      });
    }
  };

  return {
    async token(user: { id: string; name: string }, rawInput: unknown): Promise<CallToken> {
      const parsed = callTokenInputSchema.safeParse(rawInput);
      if (!parsed.success) {
        throw onlyRoomIdIsMalformed(rawInput)
          ? notFound()
          : new HttpError(400, 'VALIDATION_ERROR', 'entrada inválida', parsed.error.issues);
      }
      const { roomId, keyVersion } = parsed.data;

      await authorize(user.id, roomId, keyVersion);

      try {
        await livekit.ensureRoom(roomId);
      } catch {
        throw unavailable();
      }

      const jwt = new AccessToken(apiKey, apiSecret, {
        identity: user.id,
        name: user.name,
        ttl,
      });
      jwt.addGrant({
        room: roomId,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: false,
      });
      return {
        url,
        token: await jwt.toJwt(),
        expiresAt: new Date(now().getTime() + ttl * 1000).toISOString(),
      };
    },
  };
}

export type CallsService = ReturnType<typeof createCallsService>;
