#!/usr/bin/env bash
# Adaptador Claude Code → hooks genéricos de .agents/hooks/
# Configurado em .claude/settings.json. Lê o JSON do evento em stdin.
#   claude-code.sh pre-tool   (PreToolUse)
#   claude-code.sh post-edit  (PostToolUse)
#   claude-code.sh stop       (Stop)
set -uo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
input="$(cat)"

field() {
  node -e '
    let d = {}; try { d = JSON.parse(process.argv[1]); } catch {}
    const v = process.argv[2].split(".").reduce((o, k) => (o == null ? o : o[k]), d);
    process.stdout.write(v == null ? "" : String(v));
  ' "$input" "$1"
}

case "${1:-}" in
  pre-tool)
    tool="$(field tool_name)"
    case "$tool" in
      Bash) exec bash "$here/guard.sh" command "$(field tool_input.command)" ;;
      Edit | Write | MultiEdit | NotebookEdit)
        path="$(field tool_input.file_path)"
        [[ -z "$path" ]] && path="$(field tool_input.notebook_path)"
        exec bash "$here/guard.sh" file "$path"
        ;;
    esac
    ;;
  post-edit)
    path="$(field tool_input.file_path)"
    [[ -n "$path" ]] && exec bash "$here/check-file.sh" "$path"
    ;;
  stop)
    # Evita loop: se o agente já está continuando por causa deste hook, não bloqueia de novo.
    [[ "$(field stop_hook_active)" == "true" ]] && exit 0
    exec bash "$here/verify.sh"
    ;;
esac
exit 0
