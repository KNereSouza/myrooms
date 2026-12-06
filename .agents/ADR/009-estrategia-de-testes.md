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
- O fluxo real do Better Auth **é** exercitado (spec `auth-integracao.md`): sessão real com
  `testUtils`, login por `idToken` e um GitHub falso (só as chamadas de rede) para o redirect
  completo. Só o login com o provedor de verdade fica para a verificação manual. Os demais testes de
  rota continuam simulando a sessão por cabeçalho, que é mais simples.
- Mudar o piso de cobertura é uma decisão consciente: só sobe, e baixar exige justificativa no PR.

## Resultados (série de testes do Better Auth)

A cobertura do server foi de 70% para 94,6% de linhas e os testes de integração acharam o que os
unitários não viam:

1. **WebSocket** descartava mensagens enviadas logo após o `open` (listener registrado depois dos `await`).
2. **Adaptador `authRoutes`** devolvia o texto `"null"` em respostas sem corpo (302/204).
3. **Cadastro fora da allowlist** respondia um 403 cru no callback, em vez de redirecionar ao app com
   `?error=unable_to_create_user` (o hook lançava `APIError`).
4. **Checagem de origem/CSRF desligada em ambiente de teste** pelo próprio Better Auth. Produção já
   estava correta; os testes é que não exercitavam a regra. `createAuth` agora fixa o valor.
5. **Logger** não redigia o cofre E2EE nem `ciphertext`/`password` em mais de um nível de aninhamento.

Duas lições viraram regra: provar o teste por **mutação** (quebrar a regra de propósito e vê-lo
falhar; um teste de segurança sobreviveu à primeira mutação e foi reescrito) e conferir o que uma
biblioteca faz sob `NODE_ENV=test`.

## Resultados (Fase 1: amigos e presença)

Spec `amigos-presenca.md`, em 10 passos empilhados, cada um com teste vermelho antes e mutação depois.
Cobertura ao fim: server 96,2% de linhas e 92,0% de branches (piso 96/96/93/91), `shared-types`
89/95, `client-core` 98/96 (pacote novo, compartilhado por desktop e mobile). O que os testes
acharam antes de virar bug:

1. **`ping` sobrescrevia `away` com `online`** (a presença era regravada a cada batimento). Agora
   só renova o prazo.
2. **Corrida no WebSocket:** `presence.set` rodava solto e o `pong` saía antes de ele terminar, então
   o cliente não podia confiar na ordem. As mensagens de uma conexão passam a ser tratadas em
   ordem, uma por vez. Quem achou foi o teste de ordem (`settle`: ping/pong como barreira, sem `sleep`).
3. **`close` ligado tarde:** fechar durante a entrada podia deixar a conexão no registro. O listener
   agora nasce antes do primeiro `await`.
4. **Schema do e-mail não normalizava** espaços e maiúsculas; corrigido no schema compartilhado, para
   cliente e servidor seguirem a mesma regra.
5. **Reconexão do cliente reaproveitava uma carga em andamento** (possivelmente de antes da queda);
   reconectar passou a recarregar sempre.
6. **Pings duplicados** depois de reconectar (um mutante que sobreviveu): o relógio da conexão
   antiga não era limpo.

Padrões que valeram a pena repetir: **provar ausência de evento** com uma barreira (ping/pong) em vez
de esperar; **injetar** socket, `fetch` e timers nos clientes (a reconexão inteira é testada sem rede);
**extrair** a lógica compartilhada para um pacote (`client-core`) antes de o segundo cliente copiá-la.
Um mutante que sobrevive é código redundante ou teste faltando: aqui foi um dos dois, nas duas vezes.

