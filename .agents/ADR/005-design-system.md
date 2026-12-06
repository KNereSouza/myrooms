# ADR 005 — Design system próprio (`@myrooms/design-tokens` + `@myrooms/ui`) com Storybook e MCP

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

Os clientes (desktop, admin e mobile) estavam usando classes soltas do Tailwind (`zinc-*`,
`rounded`, `red-400`), sem identidade visual. O projeto deve seguir a identidade **kneresz**,
documentada no artefato "kneresz Design System" (claude.ai): uma estética de terminal monocromática,
toda em Space Mono, com cantos retos, sem sombras e com a gramática `[botão]`, `/filtro`,
`# título` e `> status`.

Essa identidade foi criada para um blog, que não tem semântica de estado. Um app de voz e vídeo
com E2EE precisa sinalizar ações destrutivas (sair ou encerrar a chamada), erros, conexão e
verificação de chaves.

## Decisão

1. **`packages/design-tokens`** é a fonte única dos tokens, em TS puro (`tokens.ts`), consumível
   pela web e pelo React Native. Ele inclui `theme.css` (Tailwind v4 `@theme`) espelhando os
   valores, e um teste garante que o CSS e o TS não divergem e que as cores passam no contraste
   WCAG. A fonte Space Mono é self-hosted via `@fontsource/space-mono`, para não depender de CDN
   no Electron com CSP.
2. O `theme.css` **remove a paleta, os raios e as sombras padrão do Tailwind**. Classes como
   `bg-zinc-800`, `rounded` e `shadow` deixam de existir, e só os tokens da marca geram
   utilitários (`bg-bg`, `text-fg`, `text-muted`, `border-border`, `text-accent`, `text-danger`,
   `text-ok`).
3. **Extensão semântica mínima:** além das 5 cores da marca, entram `danger` e `ok`. Elas são
   usadas só em texto ou borda, nunca como preenchimento, e sempre acompanhadas de rótulo
   textual. Estados como "falando" ou "selecionado" usam a troca de borda para `fg`, da própria
   marca, sem cor nova.
4. **`packages/ui`** reúne os componentes React DOM compartilhados por desktop e admin. Os apps
   importam `@myrooms/ui/styles.css` depois de `@import "tailwindcss"`, e o `@source` do pacote
   faz o Tailwind do app gerar as classes dos componentes.
5. **Storybook 10** (`@storybook/react-vite`) fica em `packages/ui`, com `addon-docs`,
   `addon-a11y`, `addon-themes` e **`addon-mcp`**. O MCP é exposto em
   `http://localhost:6006/mcp` e registrado em `.mcp.json`, para que agentes consultem
   componentes e stories e gerem URLs de preview.
6. **Mobile:** consome `@myrooms/design-tokens` e, desde a tela de acesso (2026-11-28),
   `packages/ui-native`, com os componentes RN equivalentes aos do `ui` (Wordmark, Intro,
   painéis de auth, Button, Input, Heading, TerminalLine, Loading).
7. **Identidade animada:** o wordmark ASCII (`brand.ts` em `design-tokens`) tem um feixe que
   corre da esquerda para a direita, trocando cada caractere de `muted` para `fg` e de volta.
   É a única animação de marca, fica dentro da regra de motion (transição de cor, sem glow) e
   respeita reduced-motion.

## Alternativas consideradas

- **shadcn/ui ou Radix com tema:** traz raios, sombras, ícones e animações que contrariam a
  marca, e removê-los dá mais trabalho do que escrever componentes pequenos.
- **Tokens em DTCG/Style Dictionary:** é um passo de build a mais para 7 cores e uma fonte. Um
  objeto TS com teste de sincronia resolve com menos peças.
- **Manter a marca 100% sem cor semântica:** a marca recomenda erros em `muted`, mas numa
  chamada sair ou encerrar precisa se distinguir das ações neutras. Optamos pela extensão mínima.

## Consequências

- ✅ Uma identidade só entre desktop e admin, e tokens prontos para o mobile.
- ✅ Agentes enxergam o catálogo de componentes via MCP enquanto implementam features.
- ✅ Usar uma cor ou raio fora da marca deixa de compilar como classe (não gera CSS).
- ⚠️ `muted` (`#737373`) fica em ~4.3:1 sobre `bg`, abaixo de 4.5:1. É um valor da marca mantido
  de propósito: use-o em papéis secundários e em 14px ou mais quando possível.
- ⚠️ Novas necessidades visuais exigem um componente ou token novo no pacote, não uma classe solta
  no app (veja a skill `create-component`).
