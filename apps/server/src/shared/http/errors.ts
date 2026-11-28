import type { ApiError } from '@myrooms/shared-types';
import type { FastifyError, FastifyPluginCallback, FastifyReply } from 'fastify';

/** Erro HTTP esperado (regra de negócio). Vira `{ error: { code, message } }` sem stack. */
export class HttpError extends Error {
  override readonly name = 'HttpError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string = code,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

/** Corpo no formato `apiErrorSchema`; omite `details` quando não houver. */
export function errorBody(code: string, message: string, details?: unknown): ApiError {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

/** Responde um erro no formato padrão (para guards e hooks, que não lançam). */
export function sendError(reply: FastifyReply, status: number, code: string, message = code) {
  return reply.status(status).send(errorBody(code, message));
}

/**
 * Formato único de erro da API (`apiErrorSchema`). Erros inesperados viram 500 genérico:
 * nunca vazam stack, SQL ou detalhes internos para o cliente (só para o log).
 */
export const errorHandlers: FastifyPluginCallback = (app, _opts, done) => {
  app.setErrorHandler((error: FastifyError | HttpError, request, reply) => {
    if (error instanceof HttpError) {
      return reply.status(error.status).send(errorBody(error.code, error.message, error.details));
    }
    const status = error.statusCode ?? 500;
    if (status >= 500) {
      request.log.error({ err: error }, 'erro inesperado');
      return reply.status(500).send(errorBody('INTERNAL_ERROR', 'erro interno'));
    }
    return reply.status(status).send(errorBody(error.code ?? 'BAD_REQUEST', error.message));
  });

  app.setNotFoundHandler((request, reply) =>
    reply
      .status(404)
      .send(errorBody('NOT_FOUND', `rota não encontrada: ${request.method} ${request.url}`)),
  );
  done();
};

// Sem encapsulamento (o mesmo que o `fastify-plugin` faz): os handlers valem para o app inteiro.
Object.assign(errorHandlers, { [Symbol.for('skip-override')]: true });
