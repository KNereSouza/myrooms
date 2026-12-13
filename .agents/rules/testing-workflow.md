# Regra: Testes e Critério de Aceite

> Status: **obrigatória** · Aplicada por: lefthook `pre-push`, hook de agente `verify.sh`

## Método: TDD estrito, spec primeiro

Sem exceção para código de produção:

1. **Spec**: formalize o comportamento em `.agents/specs/` (`_template-feature.md`): tabela
   dado/quando/então, contrato e **plano faseado**.
2. **Vermelho**: escreva o teste da fase e **rode-o falhando pelo motivo certo** (não por erro de
   import ou de sintaxe).
3. **Verde**: o mínimo de código para passar.
4. **Refatore** com os testes verdes.
5. Feche a fase com `pnpm quality` e commit. Só então a próxima.

Bug corrigido = primeiro um teste de regressão que falha. **Teste e documentação provam o
comportamento**: toda rota, regra ou evento novo chega no mesmo PR com teste e com `api.md`/docs
atualizados. Um PR sem teste para o que mudou não é aceito.

## Formato honeycomb (server)

A maior parte da confiança vem de **testes de integração**; unitários só para lógica pura; poucos
(ou nenhum) testes de ponta a ponta.

| Camada | Arquivo | O que prova | Infra |
| ------ | ------- | ----------- | ----- |
| **Integração** (maioria) | `*.int.spec.ts` | rota + serviço + Drizzle + migrations + Valkey juntos, contra o contrato do `api.md` | Postgres e Valkey reais (testcontainers) |
| Unitário | `*.spec.ts` | regra pura, validação, cálculo, modelos de animação | nenhuma |
| Visual (UI) | stories | aparência e a11y | Storybook |

- **Docker precisa estar rodando** para `pnpm test`, o pre-push e o CI. Ciclo rápido sem Docker:
  `pnpm --filter @myrooms/server test:unit`. Só integração: `test:int`.
- Harness em `apps/server/test/support/`: `global-setup.ts` sobe **um** Postgres, **um** Valkey e
  **um** SeaweedFS (S3 real) por execução (mesmas imagens do `infra/docker-compose.yml`) e aplica as
  migrations a um banco-modelo; `startTestStorage()` cria um bucket por arquivo de teste;
  `startTestApp()` clona o modelo (banco isolado por arquivo, rodando em paralelo) e devolve
  `{ app, db, kv, as(user), seedUser(user), listen(), close() }`.
- A **sessão** é simulada (`t.as({ id, email, role })`), porque não há provedor de SSO em teste.
  Todo o resto é real. Não substitua o banco por um store em memória em teste novo de server.
- **Armadilha:** o Better Auth desliga a checagem de origem/CSRF quando detecta ambiente de teste. Por isso `createAuth` fixa `advanced.disableOriginCheck: false`; não remova. Ao testar uma proteção de uma biblioteca, confira que ela não muda de comportamento sob `NODE_ENV=test` e **prove o teste por mutação** (quebre a regra de propósito e veja-o falhar).
- Cada teste de integração cria os próprios dados e **não depende de ordem** nem de outro arquivo.
- WebSocket: `t.listen()` abre uma porta livre; use `openSocket()` (`test/support/ws-client.ts`), que já espera o registro no servidor. **`settle()`** (ping/pong) é a barreira: o servidor responde em ordem, então depois dele tudo o que foi enviado antes chegou, e dá para afirmar que **não** veio evento sem `sleep`.
- Testes de PBKDF2/cofre usam o custo real (o servidor recusa menos); o `crypto-core` pode receber
  iterações menores por parâmetro, **nunca** reduza o default de produção.

## O que testar

| Alvo | Obrigatório? |
| ---- | ------------ |
| `packages/crypto-core` (todo caminho de cifra/decifra, falhas, adulteração) | **Sim**, ciclo completo |
| `packages/shared-types` (refinements, regras de schema) | **Sim** |
| `packages/client-core` (reconexão, chamadas de API, stores) | **Sim**, com socket, `fetch` e timers injetados |
| **Toda rota e evento WS do server**, incluindo 401/403/404/409/400 | **Sim**, integração |
| Regras de negócio do server (allowlist, amizades, pertencimento a sala, permissões) | **Sim** |
| Serviços com I/O externo sem container (LiveKit, S3 de nuvem) | Sim, com dependência injetada |
| Modelos puros de UI (`text-motion`, `backdrops`, `resolveAuthStep`) | Sim, unitário |
| Componentes de UI | Story com a11y; teste só se houver lógica |

## Convenções

- Arquivos `*.spec.ts` / `*.int.spec.ts` / `*.spec.tsx` em **`test/`**, na raiz do pacote, espelhando `src/` (nunca misturados ao código de produção).
- Teste comportamento observável (status, corpo, linha no banco, evento), não implementação. Nomes
  em português: `it('bloqueia e-mail fora da allowlist')`.
- Sem `test.only`/`describe.only` commitados. Sem `sleep` fixo: use `expect.poll` ou eventos.
- Regras de negócio continuam funções puras ou com dependências injetadas, para o unitário.

## Cobertura (catraca)

`pnpm test:coverage` roda tudo (unitário + integração) e **falha abaixo do piso** de cada pacote:

| Pacote | Piso (linhas / branches) | Observação |
| ------ | ------------------------ | ---------- |
| `crypto-core` | 98 / 95,5 | base do E2EE (cifra e decifra de mensagens e de anexos com AAD); piso por métrica no `vitest.config.ts` (linhas e statements 98, funções 100, branches 95,5) |
| `server` | 97 / 94 | piso por métrica no `vitest.config.ts` (linhas e statements 97, funções 95, branches 94) |
| `design-tokens` | 97 / 92 | inclui os ícones da chamada (ADR 014); piso por métrica (linhas, funções e statements 97, branches 92) |
| `client-core` | 100 / 99 | tempo real, APIs, stores de amigos e de chat, anexos (compartilhados pelo desktop e pelo mobile); linhas, funções e statements 100, branches 99 |
| `shared-types` | 90 / 96 | inclui o estado puro de amigos e presença dos clientes |

- O piso **só sobe**. Subiu a cobertura, suba o piso no `vitest.config.ts` do pacote no mesmo PR.
  Baixar exige justificativa no PR.
- Meta do server na v0.1: ≥ 90% de linhas (**atingida: 96,2%**) e **100% das rotas** com teste de integração (as rotas atuais e todo o Better Auth estão cobertas).
- **Teste de integração prova pelo menos uma coisa que o unitário não prova:** nesta série ele achou 5 bugs/lacunas reais (ADR 009, "Resultados"). Antes de dar um comportamento como coberto, quebre a regra de propósito e veja o teste falhar (mutação).
- O CI publica o resumo por pacote na página da execução e o `lcov` como artefato.

## Portões de qualidade (onde cada verificação roda)

| Quando                         | O que roda                                                   | Ferramenta |
| ------------------------------ | ------------------------------------------------------------ | ---------- |
| **Cada edição do agente**      | formata + lint do arquivo, typecheck do workspace (~0,4 s)   | `.agents/hooks/check-file.sh` |
| `git commit`                   | Biome nos arquivos staged (regras completas) + segredos       | lefthook `pre-commit` |
| mensagem de commit             | Conventional Commits (`tipo(escopo): descrição`)             | lefthook `commit-msg` |
| `git push`                     | typecheck + lint + test + arquitetura + código morto          | lefthook `pre-push` |
| **Fim de tarefa do agente**    | o mesmo do push                                               | `.agents/hooks/verify.sh` |
| **PR / push na `main`**        | job `quality` (lint, typecheck, arch, knip) + job `tests` (unitário + integração com Docker + piso de cobertura) | `.github/workflows/ci.yml` |
| **Merge na `main`**            | só com os jobs `quality` e `tests` verdes (branch protegida)  | regra do GitHub |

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
