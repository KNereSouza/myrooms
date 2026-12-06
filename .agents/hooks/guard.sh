#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Guard genérico (harness-agnostic) executado ANTES de uma ação do agente.
#
# Uso:
#   guard.sh file    <caminho>     # antes de criar/editar um arquivo
#   guard.sh command <comando>     # antes de executar um comando shell
#
# Saída: 0 = permitido | 2 = bloqueado (motivo em stderr).
# Contrato completo em .agents/hooks/README.md
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

kind="${1:-}"
shift || true
value="$*"
root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"

block() {
  echo "⛔ [myrooms guard] $1" >&2
  exit 2
}

case "$kind" in
  file)
    rel="${value#"$root"/}"
    case "$rel" in
      .env | .env.* | */.env | */.env.*)
        [[ "$rel" == *.env.example ]] || block "Edição de '$rel' bloqueada: segredos ficam fora do controle dos agentes. Altere .env.example."
        ;;
      pnpm-lock.yaml)
        block "Não edite o lockfile manualmente. Use 'pnpm add/remove'."
        ;;
      apps/mobile/android/* | apps/mobile/ios/*)
        block "android/ e ios/ são gerados por 'expo prebuild' (CNG). Altere app.json ou um config plugin."
        ;;
      apps/server/drizzle/*)
        block "Migrations são geradas por 'pnpm --filter @myrooms/server db:generate'. Siga .agents/skills/add-db-migration/SKILL.md."
        ;;
      node_modules/* | */node_modules/* | */dist/* | */out/* | .turbo/*)
        block "'$rel' é artefato gerado; não edite."
        ;;
    esac
    ;;
  command)
    # Remove corpos de heredoc (conteúdo de arquivo, não comando executado) antes de inspecionar.
    value="$(awk '
      skip { if ($0 ~ "^[[:space:]]*" delim "[[:space:]]*$") skip = 0; next }
      {
        print
        if (match($0, /<<-?[[:space:]]*["'\'']?[A-Za-z_][A-Za-z0-9_]*["'\'']?/)) {
          delim = substr($0, RSTART, RLENGTH)
          gsub(/<<-?[[:space:]]*|["'\'']/, "", delim)
          skip = 1
        }
      }
    ' <<<"$value")"
    if grep -Eq '(^|[;&|[:space:]])rm[[:space:]]+-[a-zA-Z]*r[a-zA-Z]*f?[[:space:]]+(/|~|\$HOME|\.)([[:space:]]|$)' <<<"$value"; then
      block "Remoção recursiva da raiz/home/projeto bloqueada."
    fi
    # Fluxo de git do projeto: só merge. Nada que reescreva histórico ou hashes de commits.
    if grep -Eq 'git[[:space:]]+push([^;&|]*)(--force|--force-with-lease|--force-if-includes|[[:space:]]-f([[:space:]]|$)|[[:space:]]\+[^[:space:]]+)' <<<"$value"; then
      block "Push forçado bloqueado: o histórico publicado não é reescrito. Atualize a branch com 'git merge'."
    fi
    if grep -Eq 'git[[:space:]]+(rebase|cherry-pick|filter-branch|filter-repo)([[:space:]]|$)' <<<"$value"; then
      block "rebase/cherry-pick bloqueados: o projeto trabalha com merge. Use 'git merge <branch>'."
    fi
    if grep -Eq 'git[[:space:]]+commit([^;&|]*)--amend' <<<"$value"; then
      block "--amend bloqueado: corrija com um commit novo, sem mudar hashes existentes."
    fi
    if grep -Eq 'git[[:space:]]+reset([^;&|]*)(--hard|--soft|--keep|--merge|HEAD[~^@]|[[:space:]][0-9a-f]{7,40}([[:space:]]|$))' <<<"$value"; then
      block "git reset de commits bloqueado (reescreve histórico). Para desfazer, use 'git revert'."
    fi
    if grep -Eq 'git[[:space:]]+(commit|push).*--no-verify' <<<"$value"; then
      block "--no-verify bloqueado: os hooks do lefthook são obrigatórios."
    fi
    if grep -Eq '(^|[[:space:]])(npm|yarn)[[:space:]]+(i|install|add)([[:space:]]|$)' <<<"$value"; then
      block "Este monorepo usa pnpm. Use 'pnpm add' (versões mais recentes) ou 'pnpm install'."
    fi
    if grep -Eq 'docker[[:space:]]+compose.*down.*(-v|--volumes)' <<<"$value"; then
      block "'docker compose down -v' apaga os volumes de dados locais. Peça confirmação ao humano."
    fi
    if grep -Eq '(cat|less|more|head|tail|bat)[[:space:]]+([^|;&]*/)?\.env([[:space:]]|$)' <<<"$value"; then
      block "Leitura de .env bloqueada para não expor segredos no contexto do agente."
    fi
    ;;
  *)
    echo "uso: guard.sh file <path> | guard.sh command <cmd>" >&2
    exit 1
    ;;
esac
exit 0
