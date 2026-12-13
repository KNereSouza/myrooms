import { CALL_WEBHOOK_MAX_BYTES } from '@myrooms/shared-types';
import type { FastifyPluginCallback } from 'fastify';
import type { CallEvents } from './call-events';

export interface CallWebhookRoutesOptions {
  events: CallEvents;
}

/**
 * `POST /api/calls/webhook` — chamado só pelo LiveKit. Sem sessão: a assinatura do corpo (JWT com o
 * `sha256`) é a autenticação, então o corpo chega **cru**, como texto, e passa de 64 KB só com 413.
 */
export const callWebhookRoutes: FastifyPluginCallback<CallWebhookRoutesOptions> = (
  app,
  opts,
  done,
) => {
  app.addContentTypeParser(
    'application/webhook+json',
    { parseAs: 'string', bodyLimit: CALL_WEBHOOK_MAX_BYTES },
    (_request, body, next) => next(null, body),
  );

  app.post('/webhook', { bodyLimit: CALL_WEBHOOK_MAX_BYTES }, async (request, reply) => {
    await opts.events.handle(String(request.body ?? ''), request.headers.authorization);
    return reply.status(200).send({ ok: true });
  });

  done();
};
