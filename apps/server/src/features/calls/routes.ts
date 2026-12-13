import type { ActiveCall } from '@myrooms/shared-types';
import type { FastifyPluginCallback } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { type Kv, withinLimit } from '../../shared/kv/index';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { CallsService } from './calls-service';
import type { CallState } from './calls-state';

export interface CallsRoutesOptions {
  resolveSession: SessionResolver;
  service: CallsService;
  kv: Kv;
  /** Quem está em cada chamada. */
  state: CallState;
  /** Salas da pessoa (para filtrar `GET /active`). */
  roomIdsOf: (userId: string) => Promise<string[]>;
}

/** Pedidos de token por pessoa, por minuto. */
const TOKENS_PER_MINUTE = 20;

/** `/api/calls/*` — sessão em todas as rotas. */
export const callsRoutes: FastifyPluginCallback<CallsRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.post('/token', async (request) => {
    const userId = sessionUserId(request);
    if (!(await withinLimit(opts.kv, `calltoken:${userId}`, TOKENS_PER_MINUTE, 60))) {
      throw new HttpError(429, 'RATE_LIMITED', 'muitos pedidos; tente em instantes');
    }
    const { user } = request.session as NonNullable<typeof request.session>;
    return opts.service.token({ id: userId, name: user.name }, request.body);
  });

  app.get('/active', async (request) => {
    const userId = sessionUserId(request);
    const calls: ActiveCall[] = [];
    for (const roomId of await opts.roomIdsOf(userId)) {
      const participants = await opts.state.participants(roomId);
      if (participants.length > 0) {
        calls.push({ roomId, participants });
      }
    }
    return { calls };
  });

  done();
};
