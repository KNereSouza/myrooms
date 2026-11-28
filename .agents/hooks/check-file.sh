#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Verificação por arquivo, executada DEPOIS de cada edição do agente.
#
#   check-file.sh <arquivo> [arquivo...]
#
# 1. Biome: formata e aplica correções seguras (check --write) e depois roda o lint estrito.
# 2. TypeScript: typecheck do workspace dono do arquivo (pacote mais próximo com script
#    `typecheck`). Erros em outros arquivos do workspace também aparecem: uma edição pode
#    quebrar quem a importa.
#
# Saída: 0 = ok | 2 = há erros (resumo em stderr, para o agente corrigir na hora).
# Custo típico por edição: ~0,1 s de lint + 0,4–1,5 s de typecheck (TypeScript 7 nativo).
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

root="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$root" || exit 0

lintable=()
typed=()
for f in "$@"; do
  [[ -f "$f" ]] || continue
  rel="${f#"$root"/}"
  case "$rel" in
    node_modules/* | */node_modules/* | */dist/* | */out/* | apps/mobile/android/* | apps/mobile/ios/*) continue ;;
  esac
  [[ "$rel" =~ \.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|css)$ ]] && lintable+=("$rel")
  [[ "$rel" =~ \.(ts|tsx)$ ]] && typed+=("$rel")
done
[[ ${#lintable[@]} -eq 0 ]] && exit 0

problems=""

# 1) Biome — config rápida (.agents/hooks/biome-fast): todas as regras da raiz, menos as de
#    projeto (tipos, ciclos, deps não declaradas), que indexam o repo inteiro (~2 s) e rodam
#    no pre-commit, no verify.sh e no CI.
fast=(--config-path="$root/.agents/hooks/biome-fast" --no-errors-on-unmatched)
pnpm exec biome check --write "${fast[@]}" "${lintable[@]}" >/dev/null 2>&1 || true
if ! lint_out="$(pnpm exec biome check "${fast[@]}" --max-diagnostics=15 "${lintable[@]}" 2>&1)"; then
  problems+=$'── lint (biome) ──\n'"$(grep -vE '^\s*$|^Checked |^Found |Some errors were emitted' <<<"$lint_out" | head -60)"$'\n'
fi

# 2) TypeScript — um typecheck por workspace afetado
workspace_of() {
  local dir
  dir="$(dirname "$1")"
  while [[ "$dir" != "." && "$dir" != "/" ]]; do
    if [[ -f "$dir/package.json" ]] && grep -q '"typecheck"' "$dir/package.json"; then
      echo "$dir"
      return
    fi
    dir="$(dirname "$dir")"
  done
}

checked=" "
for f in "${typed[@]+"${typed[@]}"}"; do
  ws="$(workspace_of "$f")"
  [[ -z "$ws" || "$checked" == *" $ws "* ]] && continue
  checked+="$ws "
  if ! tsc_out="$(pnpm --silent --dir "$ws" run typecheck 2>&1)"; then
    problems+="── typecheck ($ws) ──"$'\n'"$(grep -E 'error TS' <<<"$tsc_out" | head -25)"$'\n'
  fi
done

if [[ -n "$problems" ]]; then
  {
    echo "❌ [myrooms check-file] corrija antes de seguir:"
    echo "$problems"
  } >&2
  exit 2
fi
exit 0
