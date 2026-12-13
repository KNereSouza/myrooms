# syntax=docker/dockerfile:1
# Imagem do server (Fastify). Contexto de build: a RAIZ do monorepo.
#   docker build -f apps/server/Dockerfile -t myrooms-server .
# Migrations: `node dist/scripts/migrate.mjs` (serviço `migrate` do compose); o server em si: `node dist/index.mjs`.

ARG NODE_VERSION=24
ARG PNPM_VERSION=12.23.0

FROM node:${NODE_VERSION}-alpine AS build
ARG PNPM_VERSION
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --filter @myrooms/server...
RUN pnpm --filter @myrooms/server build
# Só o que roda em produção (dependências de produção + dist + drizzle), sem o resto do monorepo.
RUN pnpm --filter @myrooms/server deploy --prod --legacy /out

FROM node:${NODE_VERSION}-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out/node_modules ./node_modules
COPY --from=build --chown=node:node /out/dist ./dist
COPY --from=build --chown=node:node /out/drizzle ./drizzle
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=15s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/health || exit 1
CMD ["node", "dist/index.mjs"]
