# ADR 001 — Monorepo pnpm + Turborepo com arquitetura feature-based

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

O myrooms tem quatro clientes/serviços (server, desktop, mobile, admin) que compartilham contratos
de API, eventos em tempo real, primitivas criptográficas e presets de mídia. Divergência entre eles
(ex.: um cliente cifrando com parâmetros diferentes) quebra o E2EE silenciosamente. O time inclui
humanos e agentes de código de diferentes ferramentas.

## Decisão

- **Monorepo** com `pnpm` workspaces (`apps/*`, `packages/*`) e **Turborepo** para orquestração e cache de `build`/`typecheck`/`lint`/`test`.
- Pacotes internos exportam **TypeScript fonte** (`"exports": "./src/index.ts"`), sem etapa de build: Vite, Metro, tsx e tsdown os transpilam. O server embute os pacotes no bundle (`noExternal: /^@myrooms\//`).
- Dentro de cada app, organização **feature-based** (`features/<nome>/index.ts` como contrato público) + `shared/`.
- Qualidade unificada: **TypeScript strict** (config em `packages/config`), **Biome** (lint + format), **Vitest**, **Lefthook** (git hooks).
- Governança dos agentes em `.agents/` + `AGENTS.md`, independente de harness, com adaptadores finos por ferramenta.

## Consequências

- ✅ Um único lugar para mudar contratos (`shared-types`) e criptografia (`crypto-core`); typecheck pega quebra em todos os consumidores.
- ✅ Features removíveis/substituíveis; agentes trabalham em escopo pequeno e previsível.
- ✅ Sem passo de build para pacotes internos → DX rápida.
- ⚠️ Pacotes internos não são consumíveis fora do monorepo sem build (aceitável: são privados).
- ⚠️ React Native/Metro com pnpm exige atenção a módulos nativos duplicados; use `pnpm expo install` e `expo-doctor`.
- ⚠️ Isolamento entre features é por convenção + review (não há lint de fronteira ainda). Candidato futuro: regra de import restrito do Biome/plugin GritQL.
