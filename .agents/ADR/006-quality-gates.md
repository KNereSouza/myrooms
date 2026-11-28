# ADR 006 — Portões de qualidade: lint estrito, fronteiras verificadas e checagem a cada edição

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

Antes das features pesadas da v0.1, a revisão do repositório encontrou problemas que nenhuma
ferramenta pegava: uma rota chamada pelos três clientes que não existia, o WebSocket sem validar
`Origin` (CSWSH), o Electron sem o endurecimento do checklist oficial, Promises sem tratamento,
dependências mortas e código duplicado entre apps. As regras de arquitetura (isolamento de
features, `packages` sem `apps`) existiam só em texto. Agentes de código editam muito e rápido:
erro de tipo descoberto só no fim da tarefa custa caro.

## Decisão

1. **Biome estrito**: além do `recommended`, `noFloatingPromises`/`noMisusedPromises` (com tipos),
   `noImportCycles`, `noUndeclaredDependencies`, `noNonNullAssertion`, `noShadow`,
   `noExcessiveCognitiveComplexity` (15) etc. como **erro** (lista em `coding-standards.md`).
2. **Arquitetura executável** com **dependency-cruiser** (`.config/dependency-cruiser.cjs`, `pnpm arch`).
   Como o TypeScript 7.0 não expõe a API de compilador que ele usa, o parser é o **SWC** (nativo).
   **Provisório:** o `parser: 'swc'` está obsoleto no dependency-cruiser 18.x e será removido. Quando
   o TypeScript 7.1 sair estável, trocar para `parser: 'tsc'` e remover o `@swc/core`. O aviso
   `missing-tsc-transpiler` em cada execução é esperado até lá.
3. **Código morto** com **knip** (`.config/knip.json`, `pnpm knip`). Esqueletos de features e dependências
   planejadas ficam ignorados explicitamente, com o motivo.
4. **Checagem a cada edição do agente** (`.agents/hooks/check-file.sh`): lint do arquivo + typecheck
   do workspace, devolvendo erros na hora. Para caber em ~0,4 s, o lint usa uma config derivada
   (`.agents/hooks/biome-fast`) sem as regras de projeto, que custam ~2 s por chamada e rodam no
   commit, no fim da tarefa e no CI.
5. **Cobertura mínima** no `crypto-core` (≥ 90%).
6. **Conventional Commits** verificado no `commit-msg`.
7. **CI** (GitHub Actions) com os mesmos portões do pre-push, mais cobertura.

## Alternativas consideradas

- **ESLint + typescript-eslint** (type-aware completo, `eslint-plugin-boundaries`): ecossistema
  maior, mas segundo linter, mais lento e duplicando o Biome. Reavaliar se faltar uma regra crítica.
- **Nx module boundaries**: exigiria adotar o Nx no lugar do Turborepo.
- **Typecheck de arquivo isolado** (`tsc arquivo.ts`): ignora o `tsconfig` do workspace e erra
  resolução de pacotes; o typecheck do workspace é rápido o bastante com o TypeScript 7.
- **Instalar TypeScript 6 só para o dependency-cruiser**: duas versões do compilador no repo; o SWC
  resolve sem isso.

## Consequências

- ✅ Regras de arquitetura e segurança deixam de depender só de revisão.
- ✅ Agente recebe erro de tipo/lint na edição que o causou.
- ⚠️ Regras de projeto do Biome não rodam a cada edição; um ciclo ou Promise solta só aparece no
  commit/fim da tarefa.
- ⚠️ `noFloatingPromises`/`noMisusedPromises` são do grupo `nursery` do Biome: podem mudar de nome
  ou comportamento numa atualização (o CI avisa).
- ⚠️ Dependência planejada precisa ser lembrada no `.config/knip.json` ao implementar a feature.
- ⚠️ **Lint roda uma vez, na raiz.** Com as regras de projeto, cada `biome check` indexa o monorepo
  inteiro: um lint por pacote no Turborepo fazia o mesmo trabalho 10 vezes (~19 s contra ~2 s).
  Por isso os pacotes não têm script `lint` e o Turborepo só orquestra typecheck e testes.
