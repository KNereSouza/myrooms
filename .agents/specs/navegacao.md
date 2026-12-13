# Spec: Navegação e Conta (Fase 1b do roadmap)

> Status: **implementada** (falta só a verificação à mão, último critério de aceite). Regra: `.agents/rules/testing-workflow.md` (TDD
> estrito, honeycomb). Roadmap: `v0.1-roadmap.md`, Fase 1b (entra antes da Fase 2).

## Objetivo

Hoje cada app é uma tela só (amigos + conta empilhados). Antes de salas, chat e chamadas, o app
precisa de uma **estrutura de navegação** onde cada feature futura já tenha lugar, e de uma área
**Conta** com perfil, sessões ativas (aparelho, IP, último uso), segurança da chave e preferências.

## Estrutura (decisões já tomadas)

| Plataforma | Navegação principal | Biblioteca |
| ---------- | ------------------- | ---------- |
| Desktop | **Barra lateral fixa** à esquerda; o painel central muda conforme a seleção | `react-router` (`createHashRouter`: funciona em `file://` e no dev server; testes usam `createMemoryRouter`) |
| Mobile | **Abas embaixo** (Salas, Amigos, Conta); cada aba tem sua pilha | `@react-navigation/native`, `bottom-tabs` e `native-stack` (+ `react-native-screens`, `safe-area-context`) |
| Admin (web) | Fora desta fase: segue uma tela. Reaproveitará o `AppShell` quando ganhar mais telas | — |

Versões e instalação: `pnpm add` (a última estável); módulos nativos do mobile com
`pnpm expo install`. Isso muda o projeto nativo: **um build por aparelho, um de cada vez**.

### Destinos

| Destino | Conteúdo hoje (Fase 1b) | Conteúdo depois |
| ------- | ----------------------- | --------------- |
| **Salas** | Vazio com convite: "peça amizade e crie uma sala" (estado vazio que leva a Amigos) | Fase 2: lista de salas (DMs e grupos) por atividade, não lidas, presença da DM; abrir sala = chat |
| **Amigos** | O `FriendsPanel` atual (sem o seletor de presença nem o aviso de conexão, que sobem para o shell) | Botão "conversar" em cada amigo (abre ou cria a DM) |
| **Conta** | Perfil, Sessões, Chave, Preferências | Fase 4: dispositivos de áudio/vídeo; v0.2: log de acessos |

### Desktop: o shell

```
┌────────────────┬─────────────────────────────────────┐
│ my             │                                     │
│  rooms         │   painel central                    │
│ ────────────── │   (rota ativa)                      │
│ amigos     [2] │                                     │
│ salas          │   /amigos                           │
│   (Fase 2)     │   /salas/:id          (Fase 2)      │
│ ────────────── │   /salas/:id  + chamada (Fase 4)    │
│ ● online  ▾    │   /conta/perfil | sessoes | chave   │
│ Ana  [conta]   │          | preferencias             │
└────────────────┴─────────────────────────────────────┘
```

- Rodapé da barra: **sua presença** (`online`/`ausente`, vem do `FriendsPanel`) e o nome, que abre Conta.
  A presença é global, não é coisa só de amigos.
- Aviso "sem conexão em tempo real" é global: uma faixa no topo do painel central (some quando conecta).
- `[2]` = pedidos de amizade recebidos. Zero não mostra; acima de 99 mostra `99+`.
- Conta tem sub-navegação própria (lista de seções à esquerda do conteúdo).
- Rota inicial: `/salas` se houver salas; senão `/amigos` (Fase 1b: sempre `/amigos`).
- O `AuthGate` (login, frase-senha, desbloqueio) continua **acima** do roteador: nenhuma rota é
  alcançável sem o cofre aberto.
- Uma chamada em curso (Fase 4) não pertence a uma rota: vive no shell (`CallDock`), então navegar
  para Amigos ou Conta não a derruba.

### Mobile: o shell

```
 Salas                Amigos                 Conta
┌──────────────┐    ┌──────────────┐    ┌──────────────┐
│ salas  ● on  │    │ amigos ● on  │    │ conta        │
│ (vazio / Fase│    │ pedir por    │    │ perfil     > │
│  2: lista)   │    │ e-mail ...   │    │ sessões    > │
│              │    │ amigos (3)   │    │ chave      > │
├──────────────┤    ├──────────────┤    │ preferênc. > │
│[salas] amigos│    │ salas[amigos]│    │ [sair]       │
│        conta │    │        conta │    ├──────────────┤
└──────────────┘    └──────────────┘    │ salas amigos │
                                        │        [conta]│
                                        └──────────────┘
```

- Cabeçalho das abas mostra o chip de presença própria (toque alterna online/ausente) e, se cair a
  conexão em tempo real, a linha `sem conexão...`.
- Barra de abas no estilo terminal (`[ativa] outra`), com `accessibilityRole="tab"`, `selected` e
  badge de pedidos em Amigos. Usa o `tabBar` customizado do React Navigation (não a barra nativa).
- Estrutura: pilha raiz com `Abas` como primeira tela; **chat e chamada** (Fases 2 e 4) são telas da
  pilha raiz, então a barra de abas some nelas (padrão do React Navigation: abas dentro da primeira
  tela da pilha, não pilhas dentro das abas).
- Conta: tela de menu → pilha com Perfil, Sessões, Chave, Preferências (voltar nativo).
- Chamada ativa: faixa fina acima da barra de abas (`CallDock`) que volta para a chamada.
- `AuthGate` fica acima do navegador, como no desktop.

## Conta: o que cada seção faz

### Perfil
Nome, e-mail, provedor de login (Google/GitHub), papel (`user`/`admin`) e "chaves desbloqueadas neste
aparelho". Ação: **sair** (hoje no `AccountCard`). Nome e e-mail vêm do provedor: não são editáveis.

### Sessões ativas
Lista dos aparelhos conectados à conta: **dispositivo** (ex.: `myrooms desktop · macOS`,
`Safari · iPhone`), **IP**, **entrou em**, **último uso** e a marca **este aparelho**. Ações:
**encerrar** uma sessão e **encerrar todas as outras**. Encerrar derruba a conexão em tempo real dela
na hora (a pessoa vê a tela de login ao próximo uso ou imediatamente, se estiver aberta).

Limites que a tela precisa dizer com clareza:
- O IP é o que o server **viu**. Sem `TRUST_PROXY=true` atrás de um proxy, todos aparecem com o IP do
  proxy. Em dev aparece `127.0.0.1` ("este computador").
- O dispositivo vem do `User-Agent`, melhor esforço. No celular o login acontece no navegador do
  sistema, então a sessão aparece como "Safari/Chrome do aparelho", não como o app.
- "Último uso" tem a precisão do `session.updateAge` do Better Auth (decisão: **1 hora**).
- Sem geolocalização por IP (nenhuma chamada a serviço externo; privacidade).
- Só você vê os IPs das suas sessões. Admin não ganha tela para isso (v0.2, se necessário).

### Chave (segurança E2EE)
Estado do cofre: "criado em", parâmetros (`pbkdf2-sha256$600000` → "atual"; cofre sem `key_params`
→ "antigo, troque a frase-senha"). Ações:
- **Bloquear agora**: apaga as chaves da memória deste aparelho e volta à tela de desbloqueio. Local, sem server.
- **Trocar frase-senha**: pede a atual e a nova (mesma regra de força do onboarding), re-cifra a
  chave privada com um KEK novo (salt novo) e envia o cofre novo. **A chave pública e a privada não
  mudam**, então os envelopes das RoomKeys (Fase 2) continuam válidos e nada precisa ser re-cifrado.
  Os outros aparelhos continuam abrindo com a frase nova, pois leem o cofre do server.
- **Gerar identidade nova (reset)** fica **fora desta fase**: apagaria o acesso ao histórico de todas as
  salas. Precisa de decisão de produto (N2).

### Preferências (locais, sem server)
Guardadas no aparelho (desktop: `localStorage`; mobile: `AsyncStorage`). Valores inválidos ou
ausentes voltam ao padrão.

| Preferência | Valores | Padrão |
| ----------- | ------- | ------ |
| Tema | `sistema`, `escuro`, `claro` | `sistema` |
| Reduzir animações | `sistema`, `sempre` | `sistema` |
| Ausente automático | `desligado`, `5`, `10`, `30` min | `10` |
| Notificações de mensagem | `ligado`, `desligado` | `ligado`, mas sem efeito até a Fase 2 (a opção aparece desabilitada com o aviso "chega com as salas") |

Ausente automático: sem atividade por N minutos, a presença vai a `away`, **somente se** a escolha da
pessoa é `online`; ao voltar, volta a `online`. Quem marcou `ausente` à mão não é alterado.
Atividade = teclado/mouse (desktop, `powerMonitor` no main) ou app em primeiro plano (mobile).

## Comportamento (a spec)

Cada linha vira pelo menos um teste. **S** = server (integração), **C** = lógica de cliente
(unitário, em `client-core`/`crypto-core`), **U** = UI (story + a11y; teste só onde houver lógica).

### Sessões (server)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 1 | S. Ana com duas sessões (desktop e celular) | `GET /api/account/sessions` com a do desktop | `200`, lista de 2: `{ id, current, ipAddress, userAgent, createdAt, lastSeenAt, expiresAt }`; exatamente uma com `current: true` (a do cookie) |
| 2 | S. Qualquer resposta de sessões | inspecionar o corpo | **nenhum campo `token`** nem o valor do cookie em lugar algum |
| 3 | S. Sem sessão | `GET /api/account/sessions` | `401` |
| 4 | S. Bia também tem sessões | Ana lista | só as sessões da Ana |
| 5 | S. Ana tem uma sessão expirada | Ana lista | a expirada não aparece |
| 6 | S. Várias sessões | Ana lista | a atual primeiro, depois por `lastSeenAt` decrescente |
| 7 | S. Sessão criada com `::ffff:203.0.113.7` | listar | `ipAddress: "203.0.113.7"` (IPv4 mapeado vira IPv4); `null` continua `null` |
| 8 | S. `TRUST_PROXY` desligado e cabeçalho `X-Forwarded-For` forjado | Ana entra e lista | o IP gravado é o da conexão, nunca o do cabeçalho |
| 9 | S. Ana tem outra sessão | `DELETE /api/account/sessions/:id` dela | `204`; o cookie dessa sessão passa a `401`; a lista perde o item |
| 10 | S. Ana pede para encerrar a **própria** sessão | `DELETE` com o id atual | `409 CANNOT_REVOKE_CURRENT` (para sair, use o sign-out); nada é apagado |
| 11 | S. id de sessão de **outra pessoa** ou inexistente ou mal formado | `DELETE` | `404 NOT_FOUND` igual nos três casos, e a sessão alheia segue viva |
| 12 | S. Ana com 3 sessões | `DELETE /api/account/sessions` (todas as outras) | `200 { revoked: 2 }`; a atual segue; as outras dão `401` |
| 13 | S. Ana só tem a atual | `DELETE /api/account/sessions` | `200 { revoked: 0 }` |
| 14 | S. Sessão de Ana com WS aberto | encerrá-la (linha 9) | o socket fecha com `4401 SESSION_REVOKED`; se era a única conexão, a presença vai a `offline` e os amigos recebem `presence.update` |
| 15 | S. Ana com WS no desktop e no celular | encerrar só a do celular | só o do celular cai; Ana segue `online` para os amigos |
| 16 | S. Ana com sessões e WS | encerrar todas as outras | os sockets das outras caem; o da atual segue |
| 17 | S. Admin bane Ana (já existe a revogação das sessões) | ban | os sockets abertos de Ana fecham com `4403 BANNED` (confirmar se já ocorre; se não, corrigir) |

### Chave (server e crypto-core)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 18 | S. Ana com cofre | `PUT /api/users/me/vault` com cofre novo válido e `currentEncryptedPrivateKey` igual ao do banco | `204`; `GET /api/users/me` devolve o cofre novo; `publicKey` **idêntica** |
| 19 | S. Outro aparelho trocou o cofre antes | `PUT` com `currentEncryptedPrivateKey` desatualizado | `409 VAULT_CHANGED`; cofre intacto |
| 20 | S. Usuário sem chaves | `PUT` | `409 KEYS_NOT_SET` |
| 21 | S. Cofre novo inválido (custo KDF < 600.000, salt curto, cofre de tamanho implausível) | `PUT` | `400 INVALID_KEYS` (mesma `validateKeyUpload` do onboarding, contra a chave pública já gravada) |
| 22 | S. Corpo com campo `publicKey` ou qualquer campo a mais | `PUT` | `400 VALIDATION_ERROR` (schema estrito: a identidade não muda por aqui) |
| 23 | S. Sem sessão / banido | `PUT` | `401` / `403` |
| 24 | S. Ana troca 6 vezes em um minuto | `PUT` | a 6ª responde `429` |
| 25 | C. Cofre da Ana e frase atual correta | `changePassphrase(atual, nova, me)` | devolve cofre novo que abre com a **nova** e **não** com a antiga; mesma chave privada; salt diferente; `keyParams` atual |
| 26 | C. Frase atual errada | `changePassphrase` | falha sem gerar nada |
| 27 | C. Frase nova fraca (mesma regra do onboarding) | `changePassphrase` | falha com a mensagem da regra |
| 28 | C. Frase nova igual à atual | `changePassphrase` | falha ("escolha uma frase diferente") |

### Modelo de navegação e preferências (cliente)

| # | Dado | Quando | Então |
| - | ---- | ------ | ----- |
| 29 | C. Destinos | listar | `amigos`, `salas`, `conta`, nessa ordem no desktop; `salas`, `amigos`, `conta` no mobile |
| 30 | C. Sem salas | `initialDestination` | `amigos`; com salas, `salas` |
| 31 | C. N pedidos recebidos | `badgeLabel` | `0` → nada; `1..99` → o número; `100+` → `99+` |
| 32 | C. User-agent do desktop (`…@myrooms/desktop/0.1.0 …`) | `deviceLabel` | `myrooms desktop · macOS` (também Windows/Linux) |
| 33 | C. User-agents reais de Safari (iPhone), Chrome (Mac), Chrome (Android) | `deviceLabel` | `Safari · iPhone`, `Chrome · macOS`, `Chrome · Android` |
| 34 | C. User-agent vazio, `null` ou desconhecido | `deviceLabel` | `dispositivo desconhecido` |
| 35 | C. IP `null` / `127.0.0.1` / `::1` / `203.0.113.7` | `ipLabel` | `desconhecido` / `este computador` / `este computador` / o próprio IP |
| 36 | C. Sessão com `lastSeenAt` | `relativeTime` | `agora`, `há 5 min`, `há 3 h`, `ontem`, a data; nunca no futuro |
| 37 | C. Store de sessões | `load` | carrega a lista; erro vira mensagem, lista anterior fica |
| 38 | C. Store de sessões | `revoke(id)` com sucesso | recarrega a lista; com `409/404`, mostra a mensagem do servidor |
| 39 | C. Store de sessões | `revokeOthers` | recarrega; devolve quantas foram encerradas |
| 40 | C. Preferências sem nada salvo | ler | os padrões da tabela |
| 41 | C. Valor salvo inválido (`"xyz"`) ou JSON quebrado | ler | cai no padrão daquele campo, os demais ficam |
| 42 | C. Mudar uma preferência | gravar | persiste no storage injetado e notifica os assinantes |
| 43 | C. Ausente automático em 10 min, escolha `online` | sem atividade por 10 min | `presence.set away`; ao voltar a atividade, `online` |
| 44 | C. Escolha manual `ausente` | passa o tempo / volta atividade | nunca muda a escolha |
| 45 | C. Ausente automático `desligado` | passa muito tempo | nada acontece |

### Interface (verificação por story e à mão)

| # | Regra |
| - | ----- |
| 46 | U. Item ativo da barra lateral tem `aria-current="page"`; a barra é um `nav` com rótulo; a ordem de foco segue a visual |
| 47 | U. Abas do mobile: `accessibilityRole="tab"`, `selected`, rótulo com o badge lido ("amigos, 2 pedidos") |
| 48 | U. Toda cor de estado tem rótulo em texto (presença, "este aparelho", erros), como no resto do DS |
| 49 | U. Encerrar sessão e trocar frase pedem confirmação na própria linha (`tem certeza?`), sem diálogo no mobile |
| 50 | U. Estados vazios e de carregamento em Salas, Amigos e Sessões |

## Contrato

- **Rotas novas** (vão para `api.md` no mesmo PR da fase): `GET /api/account/sessions`,
  `DELETE /api/account/sessions/:id`, `DELETE /api/account/sessions`, `PUT /api/users/me/vault`.
  Não usamos `authClient.listSessions()` do Better Auth: ele devolve o **token** de cada sessão, que
  não pode chegar ao cliente (linha 2).
- **Schemas** (`shared-types`): `accountSessionSchema`, `accountSessionListSchema`,
  `revokeOthersResultSchema`, `changeVaultInputSchema` (estrito).
- **WS**: novo código de fechamento `4401 SESSION_REVOKED` (o cliente vai à tela de login sem tentar reconectar).
- **Registro de conexões**: passa a guardar o `sessionId` de cada socket (hoje só o usuário), para
  fechar por sessão.
- **Banco**: sem migration. `sessions` já tem `ip_address`, `user_agent`, `created_at`, `updated_at`.
  `session.updateAge = 1 h` no Better Auth.
- **Impacto em E2EE**: trocar a frase-senha mexe só no cofre (`encrypted_private_key`, `key_salt`,
  `key_params`); a identidade e os envelopes não mudam. A frase e as chaves continuam só no cliente.
  Atualizar `security-e2ee.md` (nova rota, regra do `currentEncryptedPrivateKey`) e a skill
  `e2ee-protocol` (fluxo "trocar frase-senha").
- **Pacotes novos** (`client-core`): `navigation` (destinos, badge, rota inicial), `device-label`,
  `sessions-api/store`, `preferences`, `idle-presence`. **Design system**: web `AppShell`, `NavItem`,
  `Badge`, `SubNav`, `SessionsList`, `PresenceChip`; nativo `TabBar`, `ScreenHeader`, `MenuList`,
  `SessionsList`, `PresenceChip`. Entram nos catálogos de `design-system.md`.

## Como as próximas features entram na navegação

| Fase | Entrada | Onde mora |
| ---- | ------- | --------- |
| 2 Salas e chat | lista de salas | desktop: seção `salas` da barra (com não lidas e presença da DM); mobile: aba Salas |
| 2 | chat | desktop: `/salas/:id` no painel; mobile: tela da pilha raiz (esconde as abas) |
| 2 | nova sala, membros | desktop: botão `+` da seção e painel lateral da sala; mobile: telas da pilha raiz |
| 2 | "conversar" num amigo | botão na linha do amigo: abre ou cria a DM e navega para a sala |
| 3 Anexos | anexar/baixar | dentro do chat (compositor e mensagem); sem destino novo |
| 4 Chamadas | chamar, tela compartilhada | dentro da sala (barra da sala); chamada ativa vive no `CallDock`; no mobile é tela cheia da pilha raiz |
| 4 | chamada recebida | sobreposição acima de qualquer rota + notificação do sistema |
| 4 | dispositivos de áudio/vídeo | nova seção em Conta |
| 5 Release | atualizações do app, versão | seção "sobre" em Conta |

Regra para o futuro: **destino de primeiro nível só entra com decisão explícita**; o resto é tela
dentro de um destino ou sobreposição. A barra tem espaço para três destinos.

## Plano faseado (TDD)

Cada fase é um ciclo **vermelho → verde → refatora**, termina com `pnpm quality` verde e vira um PR
empilhado (merge de cima para baixo). Linhas da tabela entre parênteses.

| Fase | Entrega | Testes (escritos primeiro) | Camada |
| ---- | ------- | -------------------------- | ------ |
| 1 | Server: rotas de sessões, normalização de IP, `updateAge` (1 a 13) | `account-sessions.int.spec.ts` | integração |
| 2 | Server: encerrar fecha o WS por sessão; ban fecha o WS (14 a 17) | `session-revoke-ws.int.spec.ts` (barreira ping/pong) | integração |
| 3 | `crypto-core`: `changePassphrase` (25 a 28) + server `PUT /me/vault` (18 a 24) | `crypto-core.spec.ts`, `vault.int.spec.ts` | unitário + integração |
| 4 | `client-core`: navegação, `deviceLabel`, `ipLabel`, `relativeTime`, store de sessões, preferências, ausente automático (29 a 45) | specs próprios | unitário |
| 5 | Design system web (`AppShell`, `NavItem`, `Badge`, `SubNav`, `SessionsList`, `PresenceChip`) + stories (46, 48 a 50) | stories com a11y | visual |
| 6 | Desktop: roteador, shell, telas de Conta; presença e conexão sobem para o shell | verificação à mão + `quality` | UI |
| 7 | Design system nativo (`TabBar`, `ScreenHeader`, `MenuList`, ...) + stories (47 a 50) | stories | visual |
| 8 | Mobile: React Navigation, abas, telas de Conta (um build por aparelho, um de cada vez) | verificação à mão + `quality` | UI |
| 9 | Docs: `api.md`, `security-e2ee.md`, skill `e2ee-protocol`, `design-system.md`, `testing-workflow.md` (pisos), ADR de navegação, roadmap | — | docs |

## Decisões em aberto

| # | Decisão | Recomendação |
| - | ------- | ------------ |
| N1 | Atalhos de teclado no desktop (`⌘K` para trocar de sala, `⌘1/2/3` para destinos) | deixar para a Fase 2, quando houver salas para trocar |
| N2 | **Reset de identidade** (esqueceu a frase-senha): o cofre não abre "nem por nós" e hoje não há saída | decidido no [ADR 015](../ADR/015-hospedagem-e-reset-de-identidade.md): na v0.1 é um processo do admin (remove a identidade; a pessoa perde o histórico antigo); botão no app fica para a v0.2 |
| N3 | Mostrar sessões/IPs também para admin (suporte) | não na v0.1 |
| N4 | Admin web adotar o `AppShell` agora | não; só quando tiver mais de uma tela |

## Fora de escopo

Reset de identidade (N2); log de acessos com histórico (só as sessões **ativas**); alerta de login
em aparelho novo; geolocalização por IP; edição de nome/foto; 2FA; notificações push; qualquer tela
de sala, chat ou chamada (Fases 2 a 4); navegação do admin web.

## Onde estão os testes

| Linhas | Arquivo |
| ------ | ------- |
| 1 a 13 | `apps/server/test/features/account/account-sessions.int.spec.ts` (e `account-service.spec.ts`, `auth/routes.spec.ts` para o IP) |
| 14 a 17 | `apps/server/test/features/account/session-revoke-ws.int.spec.ts` (e `shared/ws/connection-registry.spec.ts`, `gateway-failures.spec.ts`) |
| 18 a 24 | `apps/server/test/features/users/vault.int.spec.ts` (e `users-service.spec.ts`) |
| 25 a 28 | `packages/crypto-core/test/change-passphrase.spec.ts` |
| 29 a 31 | `packages/client-core/test/navigation.spec.ts` |
| 32 a 36 | `packages/client-core/test/account/device-label.spec.ts` (user-agents reais gravados no banco) |
| 37 a 39 | `packages/client-core/test/account/sessions-store.spec.ts`, `account-api.spec.ts` |
| 40 a 42 | `packages/client-core/test/account/preferences.spec.ts` |
| 43 a 45 | `packages/client-core/test/friends/idle-presence.spec.ts` |
| Troca de frase (cliente) | `packages/client-core/test/account/change-vault-flow.spec.ts`, `shared-types/src/account-messages.spec.ts` |
| Sessão encerrada derruba a conexão do cliente | `packages/client-core/test/realtime/realtime.spec.ts` (`onEnded`, 4401 e 4403) |
| 46 a 50 | stories (`packages/ui`: `AppShell`, `NavItem`, `SessionsList`, `ChangePassphraseForm`; `packages/ui-native`: `Abas`, `Conta`, `Sessoes*`, `TrocarFraseSenha`) com o addon a11y em modo `error` |

Mutação provada em cada fase (quebrar a regra e ver o teste falhar); o resumo está no PR de cada passo.
As telas dos apps (desktop e mobile) só ligam stores e API aos componentes do design system; a lógica
que decide algo está no `client-core` e é testada ali.

## Critérios de aceite

- [x] Todas as linhas 1 a 45 têm teste (mapa acima); 46 a 50 têm story (verificação visual à mão fica no último item).
- [x] Cobertura não caiu abaixo do piso de nenhum pacote; subiram: server 96/96/93/92, `client-core` 99/98, `shared-types` 90/96.
- [x] `api.md`, `security-e2ee.md`, `e2ee-protocol`, `design-system.md` atualizados.
- [x] Roadmap: Fase 1b marcada no PR que entrega cada item.
- [ ] Verificado à mão, um aparelho por vez: no desktop e no celular, navegar por todos os destinos;
      com duas sessões da mesma conta, ver as duas na lista, encerrar uma e vê-la cair na hora; trocar
      a frase-senha num aparelho e desbloquear o outro com a nova.
