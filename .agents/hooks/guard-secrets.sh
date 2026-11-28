#!/usr/bin/env bash
# Bloqueia commit de arquivos de segredo e de padrões óbvios de credenciais.
# Uso: guard-secrets.sh --staged   (chamado pelo lefthook pre-commit)
set -uo pipefail
files="$(git diff --cached --name-only --diff-filter=ACM)"
[[ -z "$files" ]] && exit 0

bad=0
while IFS= read -r f; do
  case "$f" in
    .env.example | */.env.example) ;;
    .env | .env.* | */.env | */.env.* | *.pem | *.key | *.p12 | *.p8 | *.jks | *.mobileprovision)
      echo "⛔ arquivo sensível no commit: $f" >&2
      bad=1
      ;;
  esac
done <<<"$files"

if git diff --cached -U0 -- . ':!*.md' ':!.env.example' ':!pnpm-lock.yaml' |
  grep -E '^\+' |
  grep -Eq '(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|ghp_[A-Za-z0-9]{36}|xox[baprs]-[A-Za-z0-9-]+|sk-[A-Za-z0-9]{32,})'; then
  echo "⛔ possível credencial em texto claro nas alterações staged." >&2
  bad=1
fi
exit "$bad"
