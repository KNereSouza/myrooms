# Regra: Testes e Critério de Aceite

> Status: **obrigatória** · Aplicada por: lefthook `pre-push`, hook de agente `verify.sh`

## O que testar (Vitest)

| Alvo                                             | Obrigatório? |
| ------------------------------------------------ | ------------ |
| `packages/crypto-core` (todo caminho de cifra/decifra, falhas, adulteração) | **Sim** — cobertura de ciclo completo |
| `packages/shared-types` (refinements, regras de schema) | **Sim** |
| Regras de negócio do server (allowlist, amizades, pertencimento a sala, permissões) | **Sim** |
| Serviços com I/O (S3, LiveKit tokens)            | Sim, com dependências falsas/injetadas |
| Rotas HTTP                                       | Recomendado: `app.inject()` do Fastify |
| Componentes de UI                                | Opcional na v0.1 |

## Convenções

- Arquivos `*.spec.ts` / `*.spec.tsx` **ao lado** do código testado.
- Teste comportamento, não implementação. Nomes descritivos em português: `it('bloqueia e-mail fora da allowlist')`.
- Regras de negócio devem ser funções puras ou com dependências injetadas (ex.: `resolveAllowedRole(email, lookup)`), para testar sem banco.
- Sem rede/banco reais em testes unitários. Testes de integração (futuros) usam a infra do `docker-compose` e ficam em `*.int.spec.ts`.
- Testes de PBKDF2 podem reduzir iterações (parâmetro explícito) — **nunca** reduza o default de produção.
- Sem `test.only`/`describe.only` commitados.

## Critério de aceite (Definition of Done)

Uma tarefa só está concluída quando **todos** retornam zero erros:

```bash
pnpm typecheck
pnpm lint
pnpm test
# ou, de uma vez (o mesmo que o hook de agente e o pre-push executam):
pnpm agents:verify
```

Além disso:
- Nova regra de negócio → novo teste.
- Bug corrigido → teste de regressão que falhava antes.
- Mudança de schema → migration gerada (skill `add-db-migration`).
- Mudança de protocolo E2EE → ADR + atualização da skill `e2ee-protocol` + incremento de `PROTOCOL_VERSION`.

Nunca use `--no-verify` para pular hooks (bloqueado pelos hooks de agente).
