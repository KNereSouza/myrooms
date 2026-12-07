import type { FastifyPluginCallback } from 'fastify';
import { HttpError } from '../../shared/http/index';
import { type Kv, withinLimit } from '../../shared/kv/index';
import { requireSession, type SessionResolver, sessionUserId } from '../../shared/middleware/index';
import type { UsersService } from './users-service';

export interface UsersRoutesOptions {
  resolveSession: SessionResolver;
  service: UsersService;
  kv: Kv;
}

/** Trocas de frase-senha por usuário, por minuto (cada uma gasta ~0,5 s de KDF no cliente, não no server). */
const VAULT_CHANGES_PER_MINUTE = 5;

/** `/api/users/*` — tudo autenticado. */
export const usersRoutes: FastifyPluginCallback<UsersRoutesOptions> = (app, opts, done) => {
  app.addHook('preHandler', requireSession(opts.resolveSession));

  app.get('/me', (request) => opts.service.getMe(sessionUserId(request)));

  app.post('/me/keys', async (request, reply) => {
    await opts.service.uploadKeys(sessionUserId(request), request.body);
    return reply.status(204).send();
  });

  app.put('/me/vault', async (request, reply) => {
    const userId = sessionUserId(request);
    if (!(await withinLimit(opts.kv, `vault-change:${userId}`, VAULT_CHANGES_PER_MINUTE, 60))) {
      throw new HttpError(429, 'RATE_LIMITED', 'muitas tentativas; tente em instantes');
    }
    await opts.service.changeVault(userId, request.body);
    return reply.status(204).send();
  });
  done();
};
