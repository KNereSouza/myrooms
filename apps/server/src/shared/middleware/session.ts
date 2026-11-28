import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Auth, AuthSession } from '../../features/auth/index';

declare module 'fastify' {
  interface FastifyRequest {
    session: AuthSession | null;
  }
}

function deny(reply: FastifyReply, status: 401 | 403, code: string) {
  return reply.status(status).send({ error: { code, message: code } });
}

/** Guard: exige sessão Better Auth válida e usuário não banido. */
export function requireSession(auth: Auth): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await auth.api.getSession({ headers: fromNodeHeaders(request.headers) });
    if (!session) return deny(reply, 401, 'UNAUTHORIZED');
    if (session.user.banned) return deny(reply, 403, 'BANNED');
    request.session = session;
  };
}

/** Guard: exige sessão com role=admin. Use após `requireSession`. */
export function requireAdmin(): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.session?.user.role !== 'admin') return deny(reply, 403, 'FORBIDDEN');
  };
}
