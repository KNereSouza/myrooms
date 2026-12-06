# Hooks de agente (harness-agnostic)

Scripts **bash puros** (+ `node` para parse de JSON nos adaptadores), sem dependência de nenhuma
ferramenta de IA. Qualquer harness que consiga executar um comando antes/depois de uma ação pode usá-los.

## Scripts genéricos

| Script            | Quando                            | Entrada                                  | Saída                                            |
| ----------------- | --------------------------------- | ---------------------------------------- | ------------------------------------------------ |
| `guard.sh`        | **Antes** de editar arquivo ou rodar comando | `guard.sh file <path>` · `guard.sh command <cmd>` | `0` permite · `2` bloqueia (motivo em stderr) |
| `check-file.sh`   | **Depois** de cada edição         | `check-file.sh <arquivo>...`             | `0` ok · `2` erros de lint/tipo (em stderr)       |
| `verify.sh`       | **Ao final** da tarefa / antes de encerrar | —                                 | `0` ok · `2` falhou (resumo dos erros em stderr) |
| `guard-secrets.sh`| `git commit` (lefthook)           | `--staged`                               | `≠0` se houver arquivo/credencial sensível        |
| `commit-msg.sh`   | mensagem de commit (lefthook)     | `<arquivo-da-mensagem>`                  | `≠0` fora do Conventional Commits                 |

### `check-file.sh` — verificação a cada edição

1. **Biome** com `.agents/hooks/biome-fast/biome.json`: herda **todas** as regras da raiz, menos as
   de projeto (`noFloatingPromises`, `noMisusedPromises`, `noImportCycles`, `noUndeclaredDependencies`).
   Essas indexam o repositório inteiro (~2 s por chamada) e rodam no pre-commit, no `verify.sh` e
   no CI. Com isso o lint de um arquivo leva ~50 ms. Formata e aplica correções seguras antes.
2. **TypeScript**: typecheck do workspace dono do arquivo (pacote mais próximo com script
   `typecheck`), de 0,4 a 1,5 s com o TypeScript 7 nativo. Mostra também erros que a edição causou
   em outros arquivos do mesmo workspace.

Custo total típico: **~0,4 s por edição**. Exit `2` devolve os erros ao agente para ele corrigir na hora.

O que o `guard.sh` bloqueia:
- editar `.env*` (exceto `.env.example`), `pnpm-lock.yaml`, `apps/mobile/android|ios`, `apps/server/drizzle/`, `node_modules`, `dist`, `out`;
- remoção recursiva de `/`, `~`, `$HOME` ou `.`;
- reescrita de histórico: push forçado (inclusive `--force-with-lease` e `+refspec`), `rebase`,
  `cherry-pick`, `commit --amend`, `reset` de commits e `filter-branch`/`filter-repo` (o projeto
  trabalha só com merge; para desfazer, `git revert`);
- pular git hooks (flag no-verify);
- `npm`/`yarn` install (use pnpm);
- `docker compose down` com remoção de volumes;
- leitura de `.env` via `cat`/`head`/`tail`.

O corpo de heredocs (`<<'EOF' … EOF`) é ignorado na inspeção de comandos — é conteúdo de arquivo,
não comando executado.

Para adicionar uma regra: edite **apenas** `guard.sh` — todos os harnesses herdam.

## Adaptadores existentes

### Claude Code — `adapters/claude-code.sh`
Ligado em `.claude/settings.json` (`PreToolUse` → `pre-tool` → `guard.sh`; `PostToolUse` → `post-edit` →
`check-file.sh`; `Stop` → `stop` → `verify.sh`).
Lê o JSON do evento em stdin (`tool_name`, `tool_input.file_path`, `tool_input.command`, `stop_hook_active`).
Exit `2` bloqueia a ferramenta e devolve o stderr ao modelo.

## Conectando outro harness

Escreva `adapters/<harness>.sh` que:
1. Leia o payload do evento do seu harness (stdin JSON, env vars ou args).
2. Extraia o **caminho do arquivo** ou o **comando**.
3. Chame `guard.sh` / `format.sh` / `verify.sh` e traduza o exit code para o formato que o harness espera
   (ex.: alguns esperam JSON de permissão em stdout em vez de exit `2`).
4. Registre o adaptador no arquivo de configuração de hooks do harness (consulte a documentação dele) e adicione uma linha na tabela de `.agents/README.md`.

Harness sem suporte a hooks: os **git hooks do lefthook** (`pre-commit`: Biome + segredos;
`pre-push`: typecheck + lint + test) continuam garantindo o mínimo, e o agente deve rodar
`pnpm agents:verify` manualmente antes de concluir (exigido em `AGENTS.md`).

## Testando manualmente

```bash
bash .agents/hooks/guard.sh file .env; echo $?                  # 2
bash .agents/hooks/guard.sh command "pnpm add zod"; echo $?     # 0
echo '{"tool_name":"Bash","tool_input":{"command":"npm i x"}}' | bash .agents/hooks/adapters/claude-code.sh pre-tool; echo $?  # 2
```
