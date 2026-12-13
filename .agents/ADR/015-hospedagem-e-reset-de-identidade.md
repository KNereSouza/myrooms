# ADR 015: Hospedagem da v0.1 e reset de identidade

- Status: aceita
- Data: 2026-12-13

## Contexto

A Fase 5 (primeira versão utilizável, [`releases.md`](../specs/releases.md)) travava em duas
decisões: **D3** (onde o servidor roda; sem isso não há URL de OAuth, de webhook do LiveKit nem
certificado) e **N2** (o que fazer quando alguém esquece a frase-senha; o cofre é zero-knowledge e
nem o servidor consegue abri-lo). O app é privado, com poucos usuários convidados.

## Decisão

### D3: uma VPS com Docker Compose e S3 externo

1. **Uma VPS** roda tudo em containers com o compose do repositório: `server`, `admin`, Postgres,
   Valkey, LiveKit e um **proxy com TLS automático** (Caddy) na frente de API, admin e sinalização.
2. **Anexos em S3 externo** (Cloudflare R2 ou equivalente), por URLs presigned, para o disco da VPS
   não encher e o backup do servidor ficar pequeno (o SeaweedFS segue só como S3 de desenvolvimento).
3. **LiveKit com IP público** e as portas de mídia (UDP e `7881`) abertas na VPS; TURN para redes
   restritivas. Por isso o LiveKit não vai para uma plataforma gerenciada sem UDP.
4. Imagens com **versão fixa** (nada de `latest`), segredos fora do repositório, migrations como passo
   único antes do server (`node dist/scripts/migrate.mjs`).

### N2: reset de identidade é um processo do admin, na v0.1

1. Quem esqueceu a frase-senha pede o reset ao admin, que **remove a identidade** (cofre e chave
   pública) da pessoa; ela entra de novo, cria frase e identidade novas e é **reconvidada** para as
   salas.
2. **O histórico antigo fica ilegível para ela** (as chaves de sala estavam seladas para a identidade
   perdida). Isso é a consequência normal do E2EE e vai nas notas da versão e na tela de criação da frase.
3. O processo é documentado no runbook de operação; **não há** botão de reset no app na v0.1.

## Consequências

- Nenhuma feature nova de reset na v0.1; o botão no app (com rotação de chaves das salas) entra como
  candidata da v0.2.
- Um admin pode tirar a identidade de alguém: é uma operação de suporte que precisa de log de
  auditoria no servidor (item de segurança do rc).
- A hospedagem numa VPS só tem ponto único de falha: backup diário com teste de restauração (5c) é
  obrigatório antes da tag.
