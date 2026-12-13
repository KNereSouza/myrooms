---
name: create-feature
description: Cria uma nova feature no monorepo myrooms (server Fastify, desktop, mobile ou admin) seguindo a arquitetura feature-based — schemas Zod compartilhados, plugin de rotas, serviço testável, contrato público via index.ts e testes Vitest. Use ao implementar qualquer funcionalidade nova (amizades, salas, mensagens, chamadas, allowlist etc.).
---

# Skill: criar uma feature

Leia antes: `.agents/rules/architecture.md`, `.agents/rules/coding-standards.md` e, se envolver
conteúdo do usuário, `.agents/rules/security-e2ee.md`.

## Método: TDD estrito, em fases

Antes de qualquer código: copie `.agents/specs/_template-feature.md` para `.agents/specs/<nome>.md`,
preencha a tabela dado/quando/então e o **plano faseado**. Em **cada fase**: (1) escreva o teste de
integração (`*.int.spec.ts`, ver `testing-workflow.md`) e **veja-o falhar** pelo motivo certo;
(2) implemente o mínimo; (3) refatore; (4) `pnpm quality` e commit. Os itens 3 a 5 do checklist
abaixo acontecem **dentro** desse ciclo, com o teste primeiro. Rota nova atualiza `api.md` no mesmo PR.

## Checklist

- [ ] 0. Spec e plano faseado em `.agents/specs/<nome>.md`
- [ ] 1. Contrato em `packages/shared-types` (schemas Zod de input/output + eventos WS novos)
- [ ] 2. Schema de banco, se necessário → skill `add-db-migration`
- [ ] 3. Server: `service` (regra de negócio, deps injetadas) + `routes` (plugin Fastify) + `index.ts`
- [ ] 4. Registrar o plugin em `apps/server/src/app.ts`
- [ ] 5. Testes **escritos antes**: integração `*.int.spec.ts` de cada rota/evento (todos os status do contrato) e `*.spec.ts` das regras puras
- [ ] 6. Cliente(s): pasta `features/<nome>/` com `index.ts`, store Zustand local e componentes
- [ ] 7. `pnpm agents:verify` zerado

## 1. Contrato compartilhado

`packages/shared-types/src/<nome>.ts` e exporte em `src/index.ts`:

```ts
import { z } from 'zod';
import { idSchema, isoDateSchema, uuidSchema } from './common';

export const thingSchema = z.object({
  id: uuidSchema,
  ownerId: idSchema,
  createdAt: isoDateSchema,
});
export type Thing = z.infer<typeof thingSchema>;

export const createThingInputSchema = z.object({ /* ... */ });
export type CreateThingInput = z.input<typeof createThingInputSchema>;
```

Eventos em tempo real: adicione variantes em `ws-events.ts` (`clientWsEventSchema` / `serverWsEventSchema`).

## 2. Server — estrutura

```text
apps/server/src/features/<nome>/
├── index.ts               # export { thingRoutes } + tipos públicos
├── <nome>-service.ts      # regra de negócio pura / deps injetadas
├── <nome>-repository.ts   # queries Drizzle (opcional, se o service crescer)
└── routes.ts              # plugin Fastify
```

Os testes ficam em `apps/server/test/features/<nome>/` (`<nome>-service.spec.ts`, `<nome>.int.spec.ts`).

### Service (testável, sem Fastify)

```ts
import type { Db } from '../../shared/db/index';
import { schema } from '../../shared/db/index';

export class ThingNotFoundError extends Error {
  override readonly name = 'ThingNotFoundError';
}

export function createThingService(deps: { db: Db }) {
  return {
    async create(ownerId: string, input: CreateThingInput) {
      // regra de negócio aqui
    },
  };
}
export type ThingService = ReturnType<typeof createThingService>;
```

### Routes (plugin Fastify)

```ts
import { createThingInputSchema } from '@myrooms/shared-types';
import type { FastifyInstance } from 'fastify';
import type { Auth } from '../auth/index';
import { requireSession } from '../../shared/middleware/index';
import type { ThingService } from './thing-service';

export async function thingRoutes(app: FastifyInstance, opts: { auth: Auth; service: ThingService }) {
  app.addHook('preHandler', requireSession(opts.auth));

  app.post('/', async (request, reply) => {
    const parsed = createThingInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: { code: 'VALIDATION_ERROR', message: 'Entrada inválida', details: parsed.error.issues },
      });
    }
    const userId = request.session!.user.id; // garantido pelo requireSession
    return reply.status(201).send(await opts.service.create(userId, parsed.data));
  });
}
```

> Evite `!` quando puder: crie um helper `getUserId(request)` em `shared/middleware` que lança se não houver sessão.

### Registro em `app.ts`

```ts
const thingService = createThingService({ db });
await app.register(thingRoutes, { prefix: '/api/things', auth, service: thingService });
```

Admin-only: adicione `app.addHook('preHandler', requireAdmin())` após `requireSession`.

### Teste

```ts
import { describe, expect, it } from 'vitest';
describe('thing-service', () => {
  it('rejeita quando o usuário não é membro da sala', async () => { /* ... */ });
});
```

## 3. Clientes

```text
apps/<desktop/renderer|mobile|admin>/src/features/<nome>/
├── index.ts               # export { ThingScreen, useThings }
├── thing-store.ts         # Zustand local da feature
├── use-things.ts          # hooks que chamam shared/api
└── thing-screen.tsx       # componentes (PascalCase no nome do componente, kebab-case no arquivo)
```

- Requisições: use os clientes de `shared/api` e valide respostas com o schema de `@myrooms/shared-types`.
- Conteúdo do usuário: cifre/decifre com `@myrooms/crypto-core` **antes** de enviar/depois de receber.
- Desktop: recursos nativos só via `window.myrooms` (adicione ao `main/bridge-types.ts` + `preload.ts` + handler em `main/`).

## Anti-padrões (rejeitar em review)

- Importar `../outra-feature/arquivo-interno`.
- Validar input "na mão" sem Zod, ou tipo duplicado em vez de `z.infer`.
- Lógica de negócio dentro do handler da rota.
- `console.log` no server; `any` em qualquer lugar.
- Endpoint que recebe/retorna plaintext de mensagem ou anexo.
