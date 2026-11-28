#!/usr/bin/env bash
# Formata + aplica correções seguras do Biome nos arquivos alterados pelo agente.
# Uso: format.sh <arquivo> [arquivo...]   — nunca bloqueia (sempre exit 0).
set -uo pipefail
root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root" || exit 0
files=()
for f in "$@"; do
  [[ -f "$f" ]] && [[ "$f" =~ \.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|css)$ ]] && files+=("$f")
done
[[ ${#files[@]} -eq 0 ]] && exit 0
pnpm exec biome check --write --no-errors-on-unmatched "${files[@]}" >/dev/null 2>&1 || true
exit 0
