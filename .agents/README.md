# `.agents/` — governança dos agentes

Fonte única de verdade, **independente de harness**, para regras, decisões, especificações,
procedimentos e hooks do projeto.

```text
.agents/
├── rules/        Regras sempre aplicáveis (arquitetura, código, segurança, testes)
├── skills/       Procedimentos passo a passo no formato Agent Skills (SKILL.md)
├── specs/        Especificações funcionais por versão
├── ADR/          Architecture Decision Records (imutáveis; substitua com um novo ADR)
└── hooks/        Scripts executáveis de guardrail + adaptadores por harness
```

## Como cada ferramenta consome isto

| Harness      | Instruções                        | Skills                                   | Hooks                                         |
| ------------ | --------------------------------- | ---------------------------------------- | --------------------------------------------- |
| Claude Code  | `.claude/CLAUDE.md` → importa `AGENTS.md` | `.claude/skills` → symlink p/ `.agents/skills` | `.claude/settings.json` → `hooks/adapters/claude-code.sh` |
| Codex        | `AGENTS.md` (nativo)              | `.agents/skills` (nativo)                | ver `hooks/README.md`                         |
| Cursor       | `AGENTS.md` (nativo)              | referência manual                        | ver `hooks/README.md`                         |
| Gemini CLI   | `.gemini/settings.json` → `AGENTS.md` | `.agents/skills` (nativo — não crie `.gemini/skills`) | ver `hooks/README.md`          |
| Outros       | `AGENTS.md`                       | referência manual                        | `lefthook` (git) é a última barreira          |

Independente do harness, os **git hooks** (`.config/lefthook.yml`) aplicam lint, verificação de segredos,
typecheck e testes em `commit`/`push` — inclusive para humanos.

## Manutenção

- Mudou uma convenção? Atualize a regra em `rules/` **e** o resumo em `AGENTS.md`.
- Decisão arquitetural nova ou revertida? Crie `ADR/NNN-titulo.md` (não reescreva ADRs antigos; marque-os como `Substituído por NNN`).
- Procedimento repetido 2+ vezes? Vire uma skill em `skills/<nome>/SKILL.md`.
