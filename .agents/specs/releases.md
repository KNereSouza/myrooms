# Plano de releases

> Do v0.1.0 em diante. Escopo funcional da v0.1 em [`v0.1-core.md`](v0.1-core.md); fases em
> [`v0.1-roadmap.md`](v0.1-roadmap.md) (a Fase 5 é o caminho até a tag `v0.1.0`). Este documento diz
> **como** lançar e **o que vem depois**. Atualize os checkboxes no PR que entrega o item.

## Versionamento

- **SemVer em 0.x.** Mudança de comportamento ou de protocolo sobe a *minor* (`0.2.0`); correção sobe a
  *patch* (`0.1.1`). Antes da `1.0.0`, uma *minor* pode quebrar compatibilidade, e as notas dizem como.
- **Uma versão para o monorepo.** Uma tag `vX.Y.Z` vale para server, desktop, mobile e admin; os quatro
  `package.json` e o `app.json` do mobile andam juntos (hoje todos em `0.1.0`).
- **Contador de build do mobile** (`versionCode` no Android, `buildNumber` no iOS) sobe a cada binário
  enviado, mesmo que a versão não mude.
- **Candidatas:** `vX.Y.Z-rc.N`, marcadas como *pre-release* no GitHub. Só vira `vX.Y.Z` o rc que passou
  no teste de fumaça sem mudar nenhum arquivo.
- **Protocolo versionado.** Os formatos cifrados já carregam versão (`key_params`, AAD `v1`, `info` do
  HKDF). Quem quebrar um formato precisa de migração e de ADR **antes** do release, porque o servidor
  nunca vê o conteúdo e não pode reescrevê-lo.
- **Cliente antigo x servidor novo.** Na v0.x o servidor segue compatível com o cliente da versão
  anterior por pelo menos uma *minor*; rotas que mudam de contrato entram em `api.md` no mesmo PR.

## Fluxo de um release

1. **Congelar:** só correções entram na `main` até a tag. O `pnpm quality` e o `pnpm test:coverage`
   passam, e o CI (`quality` e `tests`) está verde.
2. **Subir a versão** nos quatro `package.json` e no `app.json` (PR `chore(release): vX.Y.Z-rc.1`).
3. **Tag e artefatos:** tag anotada na `main`, e o workflow de release (item 5e) gera os instaladores
   e os anexa a um *release* rascunho.
4. **Teste de fumaça** (abaixo) em produção, com os artefatos do rc, um aparelho por vez.
5. **Promover:** sem mudança de arquivo, tag `vX.Y.Z` no mesmo commit do rc, notas e publicação.
6. **Depois:** conferir erros e logs por 48 h; correção vira `vX.Y.(Z+1)` pelo mesmo fluxo.

O histórico é imutável (sem rebase, amend ou push forçado): uma tag errada se corrige com uma tag
nova, nunca apagando a antiga.

## v0.1.0 — primeira versão utilizável (Fase 5)

**Pronto quando:** um usuário convidado instala o app a partir do link e faz tudo isso sem ajuda
(convite → login → frase-senha → amigos → chat → anexo → chamada com vídeo e tela).

### Decisões que travam o resto

- [x] **D3 — hospedagem e domínio** (decidido, [ADR 015](../ADR/015-hospedagem-e-reset-de-identidade.md)): uma VPS
      única com Docker Compose (API, admin, Postgres, Valkey, LiveKit, Caddy com TLS automático) e S3
      externo (R2 ou equivalente). **Falta escolher o provedor e registrar o domínio** (ação do dono do projeto).
- [x] **N2 — reset de identidade** (decidido, ADR 015): processo do admin, sem botão no app na v0.1. O admin remove
      a identidade e a pessoa recomeça, perdendo o histórico antigo. **Falta** escrever o runbook e a operação
      de remover identidade com log de auditoria (entrega 5i).

### Entregas

- [ ] **5a. Server em produção.** Hoje só existe o `infra/docker-compose.yml` de desenvolvimento.
      Falta: `Dockerfile` do server, compose de produção, proxy com TLS, `TRUST_PROXY=true`, `CORS_ORIGINS`
      do domínio final, segredos fora do repositório, migrations aplicadas no deploy, imagens com
      **versão fixa** (hoje `livekit-server:latest` e `seaweedfs:latest`), healthcheck e rotação de logs.
- [ ] **5b. LiveKit de produção.** Chaves próprias, portas UDP/TCP abertas (faixa de mídia e `7881`),
      `node_ip` público, TURN para redes restritivas, e o webhook apontando para
      `https://<domínio>/api/calls/webhook` (`infra/livekit.yaml` traz o lugar do comentário).
- [ ] **5c. Backups.** `pg_dump` diário com retenção e **teste de restauração** feito uma vez; o bucket com
      versionamento ou cópia. Sem backup testado não há release.
- [ ] **5d. OAuth no domínio final** (Google e GitHub): URLs de retorno, `BETTER_AUTH_URL` e os esquemas
      do desktop e do mobile conferidos em produção.
- [ ] **5e. Pipeline de release** (`.github/workflows/release.yml`, em tag `v*`): builds de desktop e Android,
      somas de verificação (SHA-256) e *release* rascunho. Segredos de assinatura só nos *secrets* do GitHub.
- [ ] **5f. Distribuição.**
      - **macOS:** certificado Developer ID e notarização (hoje a assinatura é *ad-hoc*; remover
        `identity: "-"`). Revisitar `grantFileProtocolExtraPrivileges` (ADR 008) antes de assinar.
      - **Android:** *keystore* de release (guardada fora do repositório e com cópia) e AAB/APK assinado;
        hoje o APK usa a chave de debug. Distribuição inicial por link direto ou trilha interna.
      - **iOS:** conta Apple Developer e TestFlight; sem compartilhamento de tela (D2).
      - **Windows e Linux:** os alvos existem no `electron-builder.yml`, mas **não** fazem parte da v0.1,
        a menos que a D3 diga o contrário.
- [ ] **5g. Teste de fumaça** (um aparelho por vez, em produção):
      convite pelo admin → login no celular e frase-senha → desbloqueio no desktop → pedido de amizade →
      DM e grupo → anexo de 1 MB e de 100 MiB nos dois sentidos → chamada desktop↔celular com câmera, tela
      e áudio, sem eco → tirar alguém do grupo e ver a chamada cair → reabrir após reiniciar o servidor.
- [ ] **5i. Reset de identidade pelo admin (N2).** Operação do admin que apaga cofre e chave pública da pessoa
      (rota nova em `api.md`, teste de integração, registro no log), runbook em `docs/operacao.md` e aviso
      na tela de criação da frase-senha de que esquecer a frase perde o histórico.
- [ ] **5h. Tag `v0.1.0` e notas** (o que há, o que não há, limites conhecidos, como atualizar).

### Segurança antes do primeiro rc

- [ ] `pnpm audit` sem alta/crítica nas dependências de produção; `minimumReleaseAgeExclude` revisado.
- [ ] Revisão do `security-e2ee.md` ponto a ponto contra o código (nenhum segredo em log, nenhum texto
      claro no servidor, `sem chave` sem mídia).
- [ ] Limites de taxa e tamanho conferidos em produção; origens do WebSocket e do CORS só do domínio.
- [ ] Chaves do LiveKit e segredo do Better Auth gerados novos e rotacionáveis (processo anotado).
- [ ] Política de privacidade e termos curtos (o app é privado, mas coleta e-mail e IPs de sessão).

### Limites conhecidos da v0.1 (vão nas notas)

- iOS sem compartilhamento de tela; áudio do sistema só no desktop Windows; Android compartilha só vídeo.
- Trocar a chave da sala encerra a chamada em curso (sem rotação suave).
- Sem notificações push nem toque de chamada; sem gravação; sem moderação dentro da chamada.
- Dispositivos de áudio e vídeo na conta (previstos em `navegacao.md`) ainda não existem.

## v0.1.x — patches

Correções que não mudam comportamento nem protocolo. Já conhecidas:

- [ ] Crash do simulador iOS (`libSystem`) e verificação de anexos em aparelho real.
- [ ] Contraste do token `muted` (4,17:1; alvo 4,5:1) e o aviso de render do Android.
- [ ] Reabrir o ciclo `minimumReleaseAgeExclude: expo-file-system@58.0.18`.

## v0.2 — candidatas (a priorizar depois do uso real)

Ordem sugerida por valor para quem já usa a v0.1; cada item vira spec própria antes de começar.

1. **Notificações:** push no celular (pedido de amizade, mensagem, chamada) e toque de chamada.
2. **iOS:** compartilhamento de tela (extensão de transmissão, ADR próprio).
3. **Chamadas:** rotação suave de chave no meio da chamada; dispositivos de áudio e vídeo na conta;
   áudio do sistema no macOS e Linux; moderação básica.
4. **Desktop:** atualização automática assinada; builds de Windows e Linux.
5. **Conta e admin:** log de acessos; tela de gestão de sessões para o admin, se necessário.

## Riscos e como voltar atrás

| Risco | Mitigação |
| ----- | --------- |
| Migration quebra a produção | Migrations só para frente; backup antes de cada deploy; teste da migration no rc |
| Binário com bug sai para todos | Distribuição gradual (rc para poucos) antes da tag final; versão anterior fica disponível |
| Chave de assinatura perdida | Cópia da *keystore* e dos certificados fora da máquina de quem builda |
| LiveKit sem UDP (rede do usuário) | TURN ligado e testado; o teste de fumaça inclui uma rede restrita |
| Segredo vazado | Rotação documentada (OAuth, LiveKit, Better Auth); nada de segredo no repositório |
| Protocolo cifrado muda | ADR e migração antes; cliente antigo continua lendo o formato antigo |
