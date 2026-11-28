# Hooks de agente (harness-agnostic)

Scripts **bash puros** (+ `node` para parse de JSON nos adaptadores), sem dependência de nenhuma
ferramenta de IA. Qualquer harness que consiga executar um comando antes/depois de uma ação pode usá-los.

## Scripts genéricos

| Script            | Quando                            | Entrada                                  | Saída                                            |
| ----------------- | --------------------------------- | ---------------------------------------- | ------------------------------------------------ |
| `guard.sh`        | **Antes** de editar arquivo ou rodar comando | `guard.sh file <path>` · `guard.sh command <cmd>` | `0` permite · `2` bloqueia (motivo em stderr) |
| `format.sh`       | **Depois** de editar arquivos     | `format.sh <arquivo>...`                 | sempre `0` (aplica `biome check --write`)        |
| `verify.sh`       | **Ao final** da tarefa / antes de encerrar | —                                 | `0` ok · `2` falhou (resumo dos erros em stderr) |
| `guard-secrets.sh`| `git commit` (lefthook)           | `--staged`                               | `≠0` se houver arquivo/credencial sensível        |

O que o `guard.sh` bloqueia:
- editar `.env*` (exceto `.env.example`), `pnpm-lock.yaml`, `apps/mobile/android|ios`, `apps/server/drizzle/`, `node_modules`, `dist`, `out`;
- remoção recursiva de `/`, `~`, `$HOME` ou `.`;
- push forçado sem `--force-with-lease`;
- pular git hooks (flag no-verify);
- `npm`/`yarn` install (use pnpm);
- `docker compose down` com remoção de volumes;
- leitura de `.env` via `cat`/`head`/`tail`.

O corpo de heredocs (`<<'EOF' … EOF`) é ignorado na inspeção de comandos — é conteúdo de arquivo,
não comando executado.

Para adicionar uma regra: edite **apenas** `guard.sh` — todos os harnesses herdam.

## Adaptadores existentes

### Claude Code — `adapters/claude-code.sh`
Ligado em `.claude/settings.json` (`PreToolUse` → `pre-tool`, `PostToolUse` → `post-edit`, `Stop` → `stop`).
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
