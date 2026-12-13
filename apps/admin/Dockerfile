# syntax=docker/dockerfile:1
# Painel admin (SPA estática servida pelo nginx). Contexto de build: a RAIZ do monorepo.
#   docker build -f apps/admin/Dockerfile --build-arg VITE_API_URL=https://api.exemplo.com -t myrooms-admin .
# A URL da API é embutida no build (Vite): gere uma imagem por ambiente.

ARG NODE_VERSION=24
ARG PNPM_VERSION=12.23.0

FROM node:${NODE_VERSION}-alpine AS build
ARG PNPM_VERSION
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=${VITE_API_URL}
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
WORKDIR /repo
COPY . .
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts --filter @myrooms/admin...
RUN pnpm --filter @myrooms/admin build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /repo/apps/admin/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
