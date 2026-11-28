#!/usr/bin/env bash
# Critério de aceite (.agents/rules/testing-workflow.md): typecheck + lint + test zerados.
# Uso: verify.sh            — exit 0 = ok | exit 2 = falhou (resumo em stderr).
# Usa cache do Turborepo: só reexecuta workspaces afetados.
set -uo pipefail
root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root" || exit 0

# Nada alterado desde o último commit → nada a verificar.
if git rev-parse --verify HEAD >/dev/null 2>&1 && [[ -z "$(git status --porcelain)" ]]; then
  exit 0
fi

log="$(mktemp)"
if pnpm turbo run typecheck lint test --output-logs=errors-only >"$log" 2>&1; then
  rm -f "$log"
  exit 0
fi
{
  echo "❌ [myrooms verify] typecheck/lint/test falharam. Corrija antes de concluir:"
  grep -E "error|Error|FAIL|×|✕" "$log" | grep -v "ELIFECYCLE" | head -40
  echo "(log completo: pnpm turbo run typecheck lint test)"
} >&2
rm -f "$log"
exit 2
