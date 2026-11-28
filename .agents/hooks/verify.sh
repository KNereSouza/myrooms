#!/usr/bin/env bash
# Critério de aceite (.agents/rules/testing-workflow.md): typecheck + lint + test + fronteiras
# da arquitetura (dependency-cruiser) + código morto (knip) zerados.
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
if pnpm --silent lint >"$log" 2>&1 &&
  pnpm turbo run typecheck test --output-logs=errors-only >>"$log" 2>&1 &&
  pnpm --silent arch >>"$log" 2>&1 &&
  pnpm --silent knip >>"$log" 2>&1; then
  rm -f "$log"
  exit 0
fi
{
  echo "❌ [myrooms verify] o critério de aceite falhou. Corrija antes de concluir:"
  grep -E "error|Error|FAIL|×|✕|Unused|Unlisted|violation" "$log" | grep -v "ELIFECYCLE" | head -40
  echo "(rodar tudo: pnpm quality)"
} >&2
rm -f "$log"
exit 2
