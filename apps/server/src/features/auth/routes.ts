import { fromNodeHeaders } from 'better-auth/node';
import type { FastifyPluginCallback } from 'fastify';
import type { Auth } from './auth';

export interface AuthRoutesOptions {
  auth: Auth;
  baseUrl: string;
}

/** Monta o handler do Better Auth em /api/auth/* convertendo Fastify ⇄ Fetch API. */
export const authRoutes: FastifyPluginCallback<AuthRoutesOptions> = (app, opts, done) => {
  app.route({
    method: ['GET', 'POST'],
    url: '/api/auth/*',
    handler: async (request, reply) => {
      const url = new URL(request.url, opts.baseUrl);
      const init: RequestInit = {
        method: request.method,
        headers: fromNodeHeaders(request.headers),
      };
      if (request.body !== undefined && request.method !== 'GET') {
        init.body = JSON.stringify(request.body);
      }
      const response = await opts.auth.handler(new Request(url, init));

      reply.status(response.status);
      for (const cookie of response.headers.getSetCookie()) {
        reply.header('set-cookie', cookie);
      }
      response.headers.forEach((value, key) => {
        if (key !== 'set-cookie') {
          reply.header(key, value);
        }
      });
      return reply.send(response.body ? await response.text() : null);
    },
  });
  done();
};
