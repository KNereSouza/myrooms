import type { FastifyPluginCallback } from 'fastify';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { MessagesService } from './messages-service';

export interface MessagesRoutesOptions {
  resolveSession: SessionResolver;
  service: MessagesService;
}

/** `/api/rooms/:id/messages` — histórico paginado; o envio é pelo WebSocket. */
export const messagesRoutes: FastifyPluginCallback<MessagesRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.get<{ Params: { id: string }; Querystring: unknown }>('/:id/messages', (request) =>
    opts.service.history(sessionUserId(request), request.params.id, request.query),
  );

  done();
};
