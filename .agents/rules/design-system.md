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
| Ver/explorar componentes            | Storybook: `pnpm --filter @myrooms/ui storybook` (porta 6006) |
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
| `bg`     | `bg-bg`                          | Fundo de tudo, sempre sólido. Backdrop = `bg-bg/80`    |
| `fg`     | `text-fg`, `border-fg`           | Texto primário; borda de controle em hover/foco/ativo  |
| `muted`  | `text-muted`                     | Texto secundário, placeholders, status                 |
| `border` | `border-border`                  | O único hairline (1px)                                 |
| `accent` | `hover:text-accent`              | Hover de links para conteúdo interno                   |
| `danger` | `text-danger`, `border-danger`   | *Extensão myrooms*: destrutivo, erro, falha de E2EE    |
| `ok`     | `text-ok`                        | *Extensão myrooms*: conectado, E2EE verificado, mic aberto |

- **Uma fonte:** Space Mono 400/700. O negrito é a única ênfase.
- **Raio 0 e sombra nenhuma.** Profundidade = borda + contraste.
- **Hover/foco/ativo:** troca texto e borda de `muted`/`border` para `fg`. Sem anel, sem glow, sem escala.
- **Desabilitado:** `opacity-30`.
- **Cores semânticas** (`danger`, `ok`): só em texto ou borda, nunca preenchimento, e **sempre com
  rótulo textual** (`[sair da chamada]`, `> e2ee verificado`). Cor sozinha não carrega significado.
- **Estados de destaque** (falando, selecionado): borda `fg` (`active` em `Card` e `AsciiAvatar`),
  não cor nova.
- **Ícones:** ASCII primeiro (`[+]`, `>`, `_`, `/`). Biblioteca de ícones só se a marca não der
  conta, e com ADR.
- **Avatares:** `AsciiAvatar` (emoticon determinístico pelo id do usuário). Sem foto, sem emoji.
- **Motion:** só fade (`animate-zen-in`), transição de cor (150 ms) e cursor `_` piscando.
  `prefers-reduced-motion` é respeitado globalmente.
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
  nova. Onde usar cada variante:

  | Variante | Como é | Onde |
  | -------- | ------ | ---- |
  | `dots`   | pontos espaçados, estático | telas de trabalho: painéis, listas (padrão) |
  | `grid`   | grade de `+`, estática | configurações e telas vazias |
  | `field`  | ciphertext estático nas bordas, alguns caracteres acendem | salas e chat |
  | `scan`   | pontos + linha de varredura lenta | esperas: conectando, chamando |
  | `rain`   | chuva de ciphertext nas laterais | só intro e telas de acesso |
  | `none`   | fundo sólido | telas muito densas de dados |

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
  - `## seção` = título (`Heading`)
  - `> texto` = status, erro, vazio ou carregamento (`TerminalLine`, `Loading`)
- **Erros:** `> mensagem` (em `danger` quando a ação falhou). Sem toast, sem alert, sem ❌.
- **Vazio:** uma frase curta em `muted` (`> nenhuma sala ainda`). Sem ilustração.
- **Carregando:** `> _` (`Loading`).
- **Sem emoji na UI.** Use ASCII (`--` em vez de travessão em rótulos, `//` para aparte).

## 4. Componentes (catálogo atual)

`Button`, `Chip`/`ChipGroup`, `Input`, `TextArea`, `Card`, `Heading`, `TerminalLine`, `Loading`/`Cursor`,
`AsciiAvatar`, `Dialog`, `ConfirmDialog`, `ThemeSwitcher` + `useThemePreference`.
Identidade: `Wordmark` (ASCII `my`/`rooms`; `reveal` = descriptografia + feixe, `loop`, `static`),
`Intro` (tela de entrada), `Backdrop` (fundos) e `CipherRain` (a chuva, também usada pelo `Backdrop`).
Autenticação: `AuthLayout`, `LoginPanel`, `RegisterPanel`, `PinSetupForm`, `ProviderButtons`.
O catálogo vivo é o Storybook. Via MCP, liste e consulte antes de criar algo novo.

**Mobile (`@myrooms/ui-native`):** `Wordmark`, `Intro`, `Backdrop`, `CipherRain`, `AuthLayout`, `LoginPanel`, `RegisterPanel`,
`PinSetupForm`, `Button`, `Input`, `Heading`, `TerminalLine`, `Loading`/`Cursor`, `MonoText` e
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
