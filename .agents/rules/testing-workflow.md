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

## Testes de rota (server)

Use `buildApp({ ..., logger: false, resolveSession: fake })` + `app.inject()` (ver `apps/server/src/app.spec.ts`).
O pool do Postgres e o cliente Valkey são preguiçosos: rotas que validam a entrada ou recusam
por autorização são testáveis sem banco. Regras que tocam o banco ficam no `service`, testadas com
um store em memória (ver `users-service.spec.ts`).

## Cobertura

`packages/crypto-core` exige **≥ 90%** de linhas, funções e statements (≥ 80% de branches):
`pnpm test:coverage`, no CI. Outros pacotes entram com threshold quando estabilizarem.

## Portões de qualidade (onde cada verificação roda)

| Quando                         | O que roda                                                   | Ferramenta |
| ------------------------------ | ------------------------------------------------------------ | ---------- |
| **Cada edição do agente**      | formata + lint do arquivo, typecheck do workspace (~0,4 s)   | `.agents/hooks/check-file.sh` |
| `git commit`                   | Biome nos arquivos staged (regras completas) + segredos       | lefthook `pre-commit` |
| mensagem de commit             | Conventional Commits (`tipo(escopo): descrição`)             | lefthook `commit-msg` |
| `git push`                     | typecheck + lint + test + arquitetura + código morto          | lefthook `pre-push` |
| **Fim de tarefa do agente**    | o mesmo do push                                               | `.agents/hooks/verify.sh` |
| PR / push na `main`            | tudo acima + cobertura                                        | `.github/workflows/ci.yml` |

- **Arquitetura** (`pnpm arch`, dependency-cruiser): ciclos, `packages → apps`, app → outro app,
  feature → interno de outra feature, `shared → interno de feature`, main ↔ renderer do Electron
  e design system sem domínio. Regras em `.config/dependency-cruiser.cjs`.
- **Código morto** (`pnpm knip`): arquivos, exports e dependências não usados ou não declarados.
  Dependência planejada (feature ainda não implementada) vai em `ignoreDependencies` com o motivo.

Tudo de uma vez: `pnpm quality`.

## Critério de aceite (Definition of Done)

Uma tarefa só está concluída quando **todos** retornam zero erros:

```bash
pnpm quality        # lint + typecheck + test + arch + knip
# ou: pnpm agents:verify (o mesmo que o hook de fim de tarefa e o pre-push executam)
```

Além disso:
- Nova regra de negócio → novo teste.
- Bug corrigido → teste de regressão que falhava antes.
- Mudança de schema → migration gerada (skill `add-db-migration`).
- Mudança de protocolo E2EE → ADR + atualização da skill `e2ee-protocol` + incremento de `PROTOCOL_VERSION`.

Nunca use `--no-verify` para pular hooks (bloqueado pelos hooks de agente).
