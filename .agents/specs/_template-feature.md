# Spec: <nome da feature>

> Copie este arquivo para `.agents/specs/<nome>.md` **antes** de escrever código. Status:
> rascunho | aprovada | implementada. Regra: `.agents/rules/testing-workflow.md` (TDD estrito).

## Objetivo

<Uma ou duas frases: o problema do usuário e o resultado esperado.>

## Comportamento (a spec)

Cada linha vira pelo menos um teste. Escreva como **dado/quando/então**, com o status HTTP ou o
evento exato.

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 1 |      |        |       |

## Contrato

- Rotas / eventos WS (vão para `.agents/specs/api.md` no mesmo PR).
- Schemas Zod compartilhados (`packages/shared-types`).
- Mudança de schema de banco (migration).
- Impacto em E2EE: <nenhum | descrever e atualizar `security-e2ee.md`>.

## Plano faseado (TDD)

Cada fase é um ciclo **vermelho → verde → refatora** e termina com `pnpm quality` verde e commit.

| Fase | Entrega | Testes (escritos primeiro) | Camada |
| ---- | ------- | -------------------------- | ------ |
| 1    |         |                            | integração |
| 2    |         |                            | unitário (regra pura) |

## Fora de escopo

## Critérios de aceite

- [ ] Todas as linhas da tabela de comportamento têm teste.
- [ ] Cobertura do pacote não caiu abaixo do piso.
- [ ] `api.md` e demais docs atualizados.
