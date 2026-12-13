# Regra: Design System

> Status: **obrigatória** para qualquer UI em `apps/desktop`, `apps/admin` e `apps/mobile` ·
> ADR relacionado: [005](../ADR/005-design-system.md) · Skill: [`create-component`](../skills/create-component/SKILL.md)

Identidade de origem: artefato **kneresz Design System** (claude.ai), que é o brand book
completo. Esta regra resume o que vale para o myrooms.

## 1. De onde vem cada coisa

| Precisa de…                         | Use                                                          |
| ----------------------------------- | ------------------------------------------------------------ |
| Cor, fonte, espaçamento, motion     | `@myrooms/design-tokens` (TS) ou utilitários Tailwind gerados por ele |
| Componente visual (web)             | `@myrooms/ui`                                                |
| Ver/explorar componentes            | Storybook web: `pnpm --filter @myrooms/ui storybook` (porta 6006); mobile: `pnpm --filter @myrooms/ui-native storybook` (6007, também na barra lateral do 6006 como **Mobile**) |
| Consultar componentes como agente   | MCP `storybook` em `http://localhost:6006/mcp` (`.mcp.json`)  |

- **Nunca** use valores soltos (`#hex`, `rgb()`, `px` arbitrários em `[]`) nem classes de paleta
  padrão do Tailwind. A paleta padrão foi removida, então `zinc-*`, `rounded-*` e `shadow-*` não
  geram CSS.
- Precisou de algo que não existe? **Crie no pacote** (skill `create-component`), não no app. Um
  componente com regra de negócio fica em `features/<x>/` do app, mas é montado com peças de
  `@myrooms/ui`.

## 2. Fundamentos visuais

| Token    | Classe                           | Uso                                                    |
| -------- | -------------------------------- | ------------------------------------------------------ |
| `bg`     | `bg-bg`                          | Fundo de página, sólido. Botões e campos: `bg-bg/60` com blur (ver abaixo). Backdrop de modal = `bg-bg/80` |
| `fg`     | `text-fg`, `border-fg`           | Texto primário; borda de controle em hover/foco/ativo  |
| `muted`  | `text-muted`                     | Texto secundário, placeholders, status                 |
| `border` | `border-border`                  | O único hairline (1px)                                 |
| `accent` | `hover:text-accent`              | Hover de links para conteúdo interno                   |
| `danger` | `text-danger`, `border-danger`   | *Extensão myrooms*: destrutivo, erro, falha de E2EE    |
| `ok`     | `text-ok`                        | *Extensão myrooms*: conectado, E2EE verificado, mic aberto |

- **Uma fonte:** Space Mono 400/700. O negrito é a única ênfase.
- **Raio 0 e sombra nenhuma.** Profundidade = borda + contraste.
- **Botões e campos têm corpo.** `Button` (`bordered`) e `Input`/`TextArea` usam `bg` a 60% com
  **blur do que está atrás** (`backdrop-blur-md`): o padrão do fundo aparece suavizado, e o controle
  ganha solidez sem cor nova. `link` e `Chip` não têm fundo. No mobile, o `Frosted` (`expo-blur`) faz
  o mesmo: blur real no iOS; no Android, só o `bg` translúcido até o fundo ser envolvido por um
  `BlurTargetView`.
- **Hover/foco/ativo:** troca texto e borda de `muted`/`border` para `fg`. Sem anel, sem glow, sem escala.
- **Desabilitado:** `opacity-30`.
- **Cores semânticas** (`danger`, `ok`): só em texto ou borda, nunca preenchimento, e **sempre com
  rótulo textual** (`[sair da chamada]`, `> e2ee verificado`). Cor sozinha não carrega significado.
- **Estados de destaque** (falando, selecionado): borda `fg` (`active` em `Card` e `AsciiAvatar`),
  não cor nova.
- **Ícones:** ASCII primeiro (`[+]`, `>`, `_`, `/`). Biblioteca de ícones só se a marca não der
  conta, e com ADR.
- **Avatares:** `AsciiAvatar` (emoticon determinístico pelo id do usuário). Sem foto, sem emoji.
- **Motion:** fade (`animate-zen-in`), transição de cor (150 ms), os fundos animados, o
  `carregando...` e o texto digitado de erros e confirmações (abaixo). Não há cursor `_` piscando.
  `prefers-reduced-motion` é respeitado: fundos e `Loading` ficam estáticos e o texto aparece inteiro.
- **Animações de marca** (só nas telas de entrada e acesso; não reutilize em outros elementos):
  - **Descriptografia do wordmark** (intro): o logo `my` / `rooms` começa como ciphertext base64
    embaralhado em `border` e "assenta" da esquerda para a direita, com um brilho `fg` logo atrás
    da frente.
  - **Feixe do wordmark**: depois disso, cada caractere vai de `muted` para `fg` e volta, com
    atraso proporcional à coluna. É transição de cor, sem glow nem cor nova.
  - **Chuva de ciphertext** (`CipherRain`): colunas base64 descendo devagar, **só nas faixas
    laterais** (`rainMotion.sideBand`), em `border`, com a "cabeça" em `muted`. O centro fica
    sempre limpo para conteúdo.
  - Tempos e modelos em `wordmarkMotion` / `rainMotion` / `cipherRain` (`@myrooms/design-tokens`),
    usados pelo CSS (web) e pelo Animated (RN). Com reduced-motion: logo estático e sem chuva.
- **Fundos (`Backdrop`):** padrões ASCII em `border`, atrás do conteúdo, sem gradiente nem cor
  nova. **Nenhum fundo é 100% estático, exceto o preto total (`none`)**: pontos acendem, letras
  piscam (`patternSparks`, em `design-tokens`). Animações simples e esparsas; reduced-motion as desliga.
  Onde usar cada variante:

  | Variante | Como é | Onde |
  | -------- | ------ | ---- |
  | `dots`   | pontos espaçados; alguns acendem e, de vez em quando, um vira letra | telas de trabalho: painéis, listas (padrão) |
  | `grid`   | grade de `+`, com alguns pontos que acendem | configurações e telas vazias |
  | `field`  | ciphertext estático nas bordas, alguns caracteres acendem | salas e chat |
  | `scan`   | pontos + linha de varredura lenta | esperas: conectando, chamando |
  | `rain`   | chuva de ciphertext nas laterais | só intro e telas de acesso |
  | `none`   | preto total, **o único estático** | telas muito densas de dados |

  Web: `<Backdrop variant position="fixed" />` como primeiro filho da página (ou `absolute` dentro
  de um contêiner `relative`). Mobile: `<Backdrop variant />` como primeiro filho da tela.
  Modelos e textos de uso em `backdrops.ts` (`@myrooms/design-tokens`).
- **Logo no cabeçalho:** `Wordmark size="sm" byline={false}` (com o feixe em `loop`), com um
  `h1` só para leitores de tela.
- **Ícone:** `[m]_` em Space Mono bold (`fg` + cursor `muted`) sobre `bg`. Gerado por
  `pnpm icons` (`scripts/icons/render.cjs`) para todas as plataformas; não edite os PNGs à mão.

## 3. Texto (voz)

- **Rótulos de UI em minúsculas.** Prosa longa pode ter caixa normal.
- **Gramática:**
  - `[verbo]` = botão ou link (`Button`)
  - `/filtro` = filtro ou modo (`Chip`)
  - `# título` = título ou subtítulo (`Heading`): um único `#`, **fino e translúcido**
    (`font-normal`, 40% de opacidade), só em textos estritamente mais importantes. Todos os níveis
    usam o mesmo padrão; o nível muda **apenas o tamanho da fonte**. Nada de `##` ou `###`
  - `> texto` = status, erro, vazio ou carregamento (`TerminalLine`, `Loading`)
- **Erros e confirmações:** `> mensagem` em `danger` / `ok`. A cor aparece **na hora** e a
  mensagem é **digitada rapidamente** (`TerminalLine`, ~20 ms por caractere; `typing={false}`
  desliga). Leitores de tela recebem o texto inteiro. Sem toast, sem alert, sem ❌.
- **Texto empilhado:** linhas `>` seguidas precisam de respiro. Use `gap-3` (12 px) entre elas, e
  `leading-relaxed` já vem no `TerminalLine`. Nunca coladas.
- **Vazio:** uma frase curta em `muted` (`> nenhuma sala ainda`). Sem ilustração.
- **Carregando:** `> carregando...` (`Loading`). Os pontos repetem (`.`, `..`, `...`) e, a cada
  ~5 s, o texto **cifra e decifra**. `label` vai sem pontos (`conectando`). Sem cursor piscando.
- **Sem emoji na UI.** Use ASCII.
- **Nunca `--` em textos.** Para separar uma ideia da outra, use `:` (`passo 2/2: proteja suas
  chaves`) ou uma frase nova. Também não use travessão (`—`). `//` só em linhas técnicas de status.

## 4. Componentes (catálogo atual)

`Button`, `Chip`/`ChipGroup`, `Input` (com `revealable` nas senhas), `TextArea`, `Card`, `Heading`, `TerminalLine`, `Loading`/`Cursor`,
`AsciiAvatar`, `Dialog`, `ConfirmDialog`, `ThemeSwitcher` + `useThemePreference`.
Identidade: `Wordmark` (ASCII `my`/`rooms`; `reveal` = descriptografia + feixe, `loop`, `static`),
`Intro` (tela de entrada), `Backdrop` (fundos) e `CipherRain` (a chuva, também usada pelo `Backdrop`).
Autenticação: `AuthLayout`, `LoginPanel`, `RegisterPanel`, `PassphraseSetupForm`, `UnlockForm`,
`ProviderButtons`. Telas: `AllowlistScreen` (admin), `AccountCard` e `FriendsPanel` (amigos, pedidos e presença; com `FriendRequestForm`; no mobile, `FriendsPanel` do `ui-native`, com confirmação na própria linha).
Navegação (web): `AppShell` (barra lateral fixa + área principal), `NavItem` (link com `aria-current` e `Badge`),
`Badge`, `SubNav` (seções da Conta) e `PresenceChip` (presença própria + aviso de conexão). Conta: `SessionsList`
(encerrar com `tem certeza?` na própria linha; a sessão atual é marcada em texto) e `ChangePassphraseForm`.
Salas e chat (web): `RoomList` (salas com presença em texto nas DMs e não lidas `[3]`/`[99+]`), `ChatPanel`
(título, estados abrindo/pronta/sem como abrir/erro), `MessageList` (região `log`: as próprias à direita com `você` e borda `fg`,
`enviando...`, `[falhou]` + `[tentar de novo]`, "digitando...", histórico por rolagem), `Composer` (`Enter` envia, `Shift+Enter`
quebra a linha, contador `n/4000`), `NewRoomForm` e `RoomMembersPanel` (remover com `tem certeza?`). Anexos: `Composer` com `canAttach` ganha o `[+]` (40x40, simétrico ao `↵`) e a `AttachmentChip` (`[arquivo] nome · 2,3 MB [x]`, acima do campo; a legenda é opcional); `AttachmentCard` no balão (`[arquivo] nome · 2,3 MB` + `[baixar]`; o estado `baixando...`, `pronto` ou `[falhou]` + motivo é sempre texto; nome sempre texto, cortado no fim; `[anexo ilegível]` quando não abre). Lógica pura em `chat-format`
(`unreadLabel`, `messageTime`, `composerState`, `isSendKey`, `fileSizeLabel`, `attachmentIssue`).
Chamada (web): `CallBar` (estado em texto: `> em chamada`, `[microfone ligado]`, `[câmera desligada]`, `[tela compartilhando]`, `[sair]`; região `aria-live`; `[tela]` some quando o aparelho não compartilha; reconectando desliga os botões; no fim, a mensagem e `[entrar de novo]` só quando cabe), `ParticipantGrid` (1 coluna para 1 pessoa, 2 para 2 a 4, 3 para 5 ou mais; nome, `você`, estados em texto, borda `fg` em quem fala; a tela compartilhada sobe para um destaque; sem chave mostra o texto e nunca a mídia; o vídeo é do app, entra por `media`), `CallBanner` (`em chamada · nomes` e `[entrar]`) e `ScreenSourcePicker` (telas e janelas com miniatura decorativa e **nome em texto**; `[cancelar]`). Lógica pura em `call-format` (`gridColumns`, `splitFeatured`).

Chamada (celular, `@myrooms/ui-native`): `CallBar`, `ParticipantGrid` e `CallBanner` com os mesmos textos e estados da web (`> em chamada`, `[microfone ligado]`, `[sair]`, `[entrar de novo]`), **alvos de toque de 44 pt** (`TOUCH_TARGET`), `[tela]` fora no iOS (`screenSupported=false`), grade de no máximo **2 colunas** e tela compartilhada em destaque. Sem avatar ASCII e sem seletor de fonte (o celular usa o do sistema). Lógica pura em `call-format` (`gridColumns`, `splitFeatured`, `callControls`). Stories em `Chamada/`.

**Tela de chamada (web e celular; spec `chamadas.md` itens 77 a 92, ADR 014):** a chamada tem **tela própria** (no desktop, a rota `#/chamada/:roomId` fora da casca do app; no celular, a tela toda). Cada pessoa é um **quadrado 1:1** (`ParticipantGrid`, com o lado vindo de `fitSquares` do `client-core`), centralizado, só com o nome e `mudo` sobre o quadro; o estado completo vai no nome acessível. Quem compartilha a tela ganha um quadro só da tela (`callTiles`) que vira o palco; os outros ficam numa faixa de quadrados fixos. Os **controles são ícones** (`CallBar`: microfone, câmera, tela, conversa, sair; o ícone riscado é desligado) e o estado da conexão e os avisos ficam em texto (`CallStatus`, `aria-live`). A conversa abre ao lado (desktop) ou em outra tela (celular). No celular, o ícone de tela cheia abre a tela compartilhada com o telefone deitado: **sem botões por padrão**; um toque mostra a saída, que some após 3 s (`createAutoHide`).
Salas e chat (mobile, `@myrooms/ui-native`): `RoomList` (duas seções que abrem e fecham, separadas por uma linha: `> mensagens diretas (n) *` e `> salas em grupo (n) *`; `(n)` é a quantidade, `*` marca mensagem nova, a aberta vira `v`), `ChatPanel` (o teclado é da tela que o hospeda: `KeyboardAvoidingView` com `padding` na raiz, nos dois sistemas),
`MessageList` (lista invertida; anuncia mensagem nova a leitores de tela), `Composer` (o `return` quebra a linha; `[enviar]` envia),
`NewRoomForm` e `RoomMembersPanel` (remover com `tem certeza?` na própria linha). Anexos: `Composer` com `onAttach` ganha o `[+]` (44x44, simétrico ao `↵`), `attachment` mostra a `AttachmentChip` acima do campo (o seletor de arquivos é do app; o compositor só mostra) e `attachmentError` o motivo em texto; `AttachmentCard` no balão (`baixando...`, `pronto`, `[falhou]` sempre em texto; `[anexo ilegível]`). O balão deixou de ser um único elemento acessível: só quem fala e o texto são, para `[baixar]` e `[tentar de novo]` continuarem alcançáveis por leitor de tela. A formatação pura (`chat-format`, inclui `fileSizeLabel` e `attachmentIssue`) espelha a do web.
O catálogo vivo é o Storybook. Via MCP, liste e consulte antes de criar algo novo.

**Mobile (`@myrooms/ui-native`):** `Wordmark`, `Intro`, `Backdrop`, `CipherRain`, `Frosted`, `AuthLayout`, `LoginPanel`, `RegisterPanel`,
`PassphraseSetupForm`, `UnlockForm`, `AccountCard`, `TabBar`, `ScreenHeader`, `MenuList`, `SessionsList`, `PresenceChip`, `Button`, `Input`, `Heading`, `TerminalLine`, `Loading`/`Cursor`, `MonoText` e
`usePalette`. Mesmas props e mesma voz da versão web. A fonte é carregada pelo app com
`expo-font` (`@expo-google-fonts/space-mono`), usando os nomes de `FONT`. Componente web novo
que o mobile também usa? Crie o par nos dois pacotes.

## 5. Acessibilidade

- Contraste de 4.5:1 para texto (o teste em `design-tokens` garante isso para `fg`, `accent`,
  `danger` e `ok`). `muted` é a exceção documentada da marca (~4.3:1).
- Foco visível sempre, pela troca de borda ou texto para `fg`. Nunca `outline-none` sem
  substituto.
- O addon a11y do Storybook roda em toda story com `test: 'error'`, e violações aparecem no painel.
- Controles nativos (`button`, `input`, `dialog`, `fieldset`) antes de `role=`.

## 6. Temas

- `<html data-theme="light|dark">`; sem atributo, o tema segue o SO.
- `useThemePreference()` persiste em `localStorage` (`myrooms:theme`).
- Toda story é validada nos dois temas (barra de ferramentas do Storybook).

## 7. Frase-senha (criação)

- **O gerador só preenche os campos.** `[gerar frase-senha]` coloca a frase nos dois campos
  (`frase-senha` e `confirmar`) e os **revela**; não existe um bloco à parte com a frase, então a
  tela não muda de altura nem quebra linha conforme o tamanho da frase.
- `[copiar]` copia o que está no campo `frase-senha`. Falha de cópia vira uma linha `danger`.
- Todo campo de senha tem `[ver]` / `[ocultar]` dentro dele (`Input revealable`); os dois campos
  da criação compartilham o estado, e o gerador os revela.

Voltar é sempre `[<]` (rótulo acessível "voltar"). Os balões de mensagem têm um rabinho triangular no canto de cima (lado de quem fala: esquerda para quem recebe, direita para as próprias).

Notificação (mensagem nova, contadores de não lidas) usa o token `notify` (âmbar), sempre junto de símbolo ou número, nunca só a cor.
