#!/usr/bin/env bash
# Valida a mensagem de commit no padrão Conventional Commits (chamado pelo lefthook commit-msg).
#   tipo(escopo opcional)!: descrição      ex.: feat(server): rota de chaves E2EE
set -uo pipefail
msg_file="${1:?uso: commit-msg.sh <arquivo-da-mensagem>}"
subject="$(head -n1 "$msg_file")"

# Commits de merge e de revert gerados pelo git passam. (fixup!/squash! não: o projeto não usa
# rebase, então esses commits nunca seriam absorvidos.)
[[ "$subject" =~ ^(Merge|Revert) ]] && exit 0

types='feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert'
if ! [[ "$subject" =~ ^($types)(\([a-z0-9-]+\))?!?:\ .+ ]]; then
  {
    echo "⛔ mensagem de commit fora do padrão Conventional Commits:"
    echo "   \"$subject\""
    echo "   use: <tipo>(<escopo>): <descrição>   tipos: ${types//|/, }"
  } >&2
  exit 1
fi
if (( ${#subject} > 100 )); then
  echo "⛔ assunto do commit com ${#subject} caracteres (máximo 100)." >&2
  exit 1
fi
exit 0
