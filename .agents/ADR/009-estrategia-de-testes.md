# ADR 009: Estratégia de testes (TDD estrito, honeycomb, testcontainers)

- Status: aceita
- Data: 2026-12-06

## Contexto

O projeto guarda segredos de usuários (E2EE) e controla acesso (allowlist). Até aqui os testes eram
quase todos unitários, com banco e Valkey simulados. Isso não prova o que importa: que as rotas, o
Drizzle, as migrations e o Valkey funcionam **juntos**. A cobertura medida existia só no
`crypto-core`. Um teste de integração do WebSocket já expôs um bug que os unitários não viam
(mensagens enviadas logo após o `open` eram descartadas).

## Decisão

1. **TDD estrito.** Toda mudança de comportamento segue spec → teste que falha → implementação mínima
   → refatoração. O teste vem **antes** do código, e o PR mostra isso (commits de teste antes dos de
   implementação quando fizer sentido; sempre com o teste cobrindo a mudança).
2. **Spec formal antes de código**, em `.agents/specs/`, a partir de `_template-feature.md`, com um
   **plano faseado**: cada fase é um ciclo de TDD que termina com `pnpm quality` verde.
3. **Formato honeycomb** para o server: maioria de **testes de integração** (app Fastify real +
   Drizzle + Postgres + Valkey reais), poucos unitários (regra pura, validação, cálculo), pouquíssimos
   de ponta a ponta. A UI é verificada pelo Storybook (visual + a11y), com testes só para lógica.
4. **Testcontainers** para a infraestrutura dos testes de integração (`*.int.spec.ts`): um Postgres
   e um Valkey por execução, com as migrations reais aplicadas a um banco-modelo; cada arquivo de
   teste clona o modelo (`CREATE DATABASE … TEMPLATE`) e roda isolado, em paralelo. As imagens são
   as de `infra/docker-compose.yml`.
5. **Cobertura com piso por pacote** (catraca: o piso só sobe), verificada no CI. Teste e
   documentação provam o comportamento: toda rota ou regra nova atualiza `api.md` e vem com teste.
6. **CI**: jobs `quality` (estático) e `tests` (unitários + integração + cobertura) em todo PR e na
   `main`. A `main` é protegida: PR obrigatório, os dois jobs obrigatórios, sem push direto, sem
   força, histórico imutável (ver `AGENTS.md`).

## Consequências

- `pnpm test` e o pre-push exigem **Docker** rodando. Sem Docker, use `pnpm --filter @myrooms/server
  test:unit` para o ciclo rápido; o CI roda tudo.
- Os testes de integração custam alguns segundos de inicialização dos containers; em troca, as
  migrations, o SQL e o Valkey deixam de ser pontos cegos.
- A autenticação social não é exercitada de ponta a ponta (não há provedor em teste); a sessão é
  simulada por cabeçalho. O fluxo real do Better Auth é a próxima lacuna (ver roadmap de testes).
- Mudar o piso de cobertura é uma decisão consciente: só sobe, e baixar exige justificativa no PR.
