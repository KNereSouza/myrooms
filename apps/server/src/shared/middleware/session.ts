import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyReply, FastifyRequest, preHandlerAsyncHookHandler } from 'fastify';
import type { Auth, AuthSession } from '../../features/auth/index';
import { HttpError, sendError } from '../http/index';

declare module 'fastify' {
  interface FastifyRequest {
    session: AuthSession | null;
  }
}

/** Resolve a sessão a partir dos headers. Injetável para testes (sem banco). */
export type SessionResolver = (headers: Headers) => Promise<AuthSession | null>;

/** `SessionResolver` real: lê a sessão do cookie via Better Auth. */
export function betterAuthSessionResolver(auth: Auth): SessionResolver {
  return (headers) => auth.api.getSession({ headers });
}

/** Guard: exige sessão válida e usuário não banido. Preenche `request.session`. */
export function requireSession(resolve: SessionResolver): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    const session = await resolve(fromNodeHeaders(request.headers));
    if (!session) {
      return sendError(reply, 401, 'UNAUTHORIZED');
    }
    if (session.user.banned) {
      return sendError(reply, 403, 'BANNED');
    }
    request.session = session;
  };
}

/**
 * Guard: exige role=admin. Use depois de `requireSession` (rotas `/api/admin/*`).
 * @public — usado pela feature `admin` (próxima da v0.1).
 */
export function requireAdmin(): preHandlerAsyncHookHandler {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (request.session?.user.role !== 'admin') {
      await sendError(reply, 403, 'FORBIDDEN');
    }
  };
}

/** Id do usuário autenticado. Só chame em rotas protegidas por `requireSession`. */
export function sessionUserId(request: FastifyRequest): string {
  const id = request.session?.user.id;
  if (!id) {
    throw new HttpError(401, 'UNAUTHORIZED');
  }
  return id;
}
