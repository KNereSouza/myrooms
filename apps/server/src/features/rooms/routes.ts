import type { FastifyPluginCallback } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { type Kv, withinLimit } from '../../shared/kv/index';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { RoomsService } from './rooms-service';

export interface RoomsRoutesOptions {
  resolveSession: SessionResolver;
  service: RoomsService;
  kv: Kv;
}

/** Salas criadas por pessoa, por minuto. */
const CREATIONS_PER_MINUTE = 10;

/** `/api/rooms/*` — sessão em todas as rotas. */
export const roomsRoutes: FastifyPluginCallback<RoomsRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.get('/', (request) => opts.service.list(sessionUserId(request)));

  app.post('/', async (request, reply) => {
    const userId = sessionUserId(request);
    if (!(await withinLimit(opts.kv, `room-create:${userId}`, CREATIONS_PER_MINUTE, 60))) {
      throw new HttpError(429, 'RATE_LIMITED', 'muitas salas; tente em instantes');
    }
    const { room, created } = await opts.service.create(userId, request.body);
    return reply.status(created ? 201 : 200).send(room);
  });

  app.get<{ Params: { id: string } }>('/:id', (request) =>
    opts.service.open(sessionUserId(request), request.params.id),
  );

  app.delete<{ Params: { id: string } }>('/:id', async (request, reply) => {
    await opts.service.remove(sessionUserId(request), request.params.id);
    return reply.status(204).send();
  });

  app.put<{ Params: { id: string } }>('/:id/members', async (request, reply) => {
    await opts.service.changeMembers(sessionUserId(request), request.params.id, request.body);
    return reply.status(204).send();
  });

  app.put<{ Params: { id: string } }>('/:id/read', async (request, reply) => {
    await opts.service.markRead(sessionUserId(request), request.params.id);
    return reply.status(204).send();
  });

  done();
};
