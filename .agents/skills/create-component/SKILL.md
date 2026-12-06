---
name: create-component
description: Cria ou estende um componente do design system do myrooms em packages/ui (React DOM + Tailwind v4 com os tokens de @myrooms/design-tokens), com story no Storybook, export público e checagem visual via MCP do Storybook. Use sempre que uma tela precisar de um elemento visual que ainda não existe no catálogo, ou ao adicionar token, variante ou estado novo.
---

# Skill: criar um componente do design system

Leia antes: [`.agents/rules/design-system.md`](../../rules/design-system.md) (fundamentos, voz,
catálogo) e [`.agents/rules/coding-standards.md`](../../rules/coding-standards.md).

## Checklist

- [ ] 0. Confirmar que não existe: consultar o catálogo (MCP `storybook` ou `packages/ui/src/index.ts`)
- [ ] 1. Decidir se é **componente de DS** (sem regra de negócio) ou de **feature** (fica no app)
- [ ] 2. Token novo? Editar `tokens.ts` **e** `theme.css` em `packages/design-tokens`
- [ ] 3. `packages/ui/src/<nome>/<nome>.tsx`
- [ ] 4. `packages/ui/src/<nome>/<nome>.stories.tsx` (estados: idle, active, disabled, erro, temas)
- [ ] 5. Exportar em `packages/ui/src/index.ts`
- [ ] 6. Lógica pura? `<nome>.spec.ts` ao lado
- [ ] 7. Atualizar o catálogo na seção 4 de `.agents/rules/design-system.md`
- [ ] 8. Conferir visualmente (MCP `stories-preview` ou Storybook) nos temas claro e escuro, painel a11y limpo
- [ ] 9. `pnpm agents:verify` zerado

## 0. Consultar o catálogo

Com o Storybook rodando (`pnpm --filter @myrooms/ui storybook` ou `pnpm dev`), o servidor MCP
`storybook` (`.mcp.json`) expõe a documentação e os previews dos componentes. Pergunte a ele
antes de criar: muitas vezes basta uma variante nova de `Button`, `Card` ou `TerminalLine`.

## O que o Storybook cobre

- **Web** (`packages/ui`): componentes em `Ações/`, `Formulários/`… e telas em `Telas/` (autenticação,
  allowlist do admin, conta/home). A tela é um componente **visual** do pacote (`AllowlistScreen`,
  `AccountCard`…); o app só liga estado e API a ele. Assim o Storybook mostra a tela real.
- **Mobile** (`packages/ui-native`): as histórias ficam em `packages/ui/src/mobile/` e renderizam o
  `@myrooms/ui-native` com `react-native-web`, dentro de uma moldura de celular
  (`parameters: { phone: true }`). O seletor claro/escuro do Storybook vale para elas
  (`.storybook/react-native-shim.ts`). Componente novo no `ui-native` → história lá.
- Os componentes do `ui-native` ficam fora do `react-docgen` (ele quebra ao seguir tipos do
  `react-native`); a tabela de props só existe para o web.

## 1. DS ou feature?

| É…                                                             | Onde                                   |
| -------------------------------------------------------------- | -------------------------------------- |
| Visual reutilizável, sem saber de API/store (`ParticipantTile`) | `packages/ui`                         |
| Usa store, API, WS ou crypto (`RoomMemberList` conectado)        | `apps/<app>/src/features/<x>/`, montado com `@myrooms/ui` |

Componentes de DS recebem dados por props e emitem callbacks. Nunca importam `apps/*`,
`shared-types` de domínio, stores ou clientes HTTP.

## 2. Tokens

`packages/design-tokens/src/tokens.ts` é a fonte. Ao adicionar uma cor:

1. Adicione o valor em `colors.light` e `colors.dark` e o uso em `colorUsage`.
2. Espelhe em `theme.css`: a var `--mr-<nome>` nos **três** blocos (`:root`, `[data-theme="dark"]`
   e `@media (prefers-color-scheme: dark)`) e `--color-<nome>: var(--mr-<nome>)` no `@theme inline`.
3. `pnpm --filter @myrooms/design-tokens test`: o teste de sincronia e o de contraste (4.5:1)
   precisam passar.

Cor nova é exceção: prefira borda `fg`, negrito ou `muted`. Toda cor semântica nova precisa de
justificativa no ADR 005 ou num ADR novo.

## 3. Componente

```tsx
// packages/ui/src/participant-tile/participant-tile.tsx
import type { HTMLAttributes } from 'react';
import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { cx } from '../lib/cx';

export interface ParticipantTileProps extends HTMLAttributes<HTMLDivElement> {
  userId: string;
  name: string;
  speaking?: boolean | undefined;
  muted?: boolean | undefined;
}

/** Tile de participante: avatar ASCII, nome e estado do microfone. Falando = borda `fg`. */
export function ParticipantTile({ userId, name, speaking = false, muted = false, className, ...rest }: ParticipantTileProps) {
  return (
    <div
      className={cx('flex items-center gap-3 border p-3 transition-colors', speaking ? 'border-fg' : 'border-border', className)}
      {...rest}
    >
      <AsciiAvatar seed={userId} active={speaking} />
      <span className="text-sm text-fg">{name}</span>
      <span className={cx('ml-auto text-xs', muted ? 'text-danger' : 'text-muted')}>{muted ? '[mic off]' : '[mic on]'}</span>
    </div>
  );
}
```

Regras:

- **Arquivo** em kebab-case e **componente** em PascalCase; JSDoc de uma linha no componente.
- Estenda os atributos HTML do elemento raiz e repasse `...rest`. `className` sempre por último
  no `cx()`, e serve só para layout (margem, largura).
- Props opcionais tipadas como `prop?: T | undefined` (`exactOptionalPropertyTypes`).
- Só classes de token: `bg-bg`, `text-fg`, `text-muted`, `border-border`, `border-fg`,
  `text-accent`, `text-danger`, `text-ok`. Sem `rounded`, `shadow`, gradiente ou cor da paleta
  padrão (que nem compilam).
- Elemento nativo antes de `role=` (`button`, `dialog`, `fieldset`, `label`). Foco visível pela
  troca de borda ou texto para `fg`.
- Texto da marca: rótulos em minúsculas, `[verbo]` para ações e `> ...` para status.
- Sem dependências novas de UI (Radix, ícones, animação) sem um ADR.

## 4. Story

```tsx
// packages/ui/src/participant-tile/participant-tile.stories.tsx
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ParticipantTile } from './participant-tile';

const meta = {
  title: 'Chamada/ParticipantTile',
  component: ParticipantTile,
  args: { userId: '3f2b8c1e-9a4d-4f7e-8b21-6c0d5e9a1f33', name: 'kaua' },
} satisfies Meta<typeof ParticipantTile>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
export const Speaking: Story = { args: { speaking: true } };
export const Muted: Story = { args: { muted: true } };
```

- `title` com grupo em português: `Ações/`, `Formulários/`, `Feedback/`, `Layout/`,
  `Overlay/`, `Identidade/`, `Chamada/`, `Tipografia/`.
- Uma story por estado relevante. Dados de exemplo realistas do myrooms (salas, amigos, chamadas),
  em português e minúsculas.
- Story com estado interno: `render: function NomeStory() { useState… }` (nome nomeado para os
  hooks passarem no lint).
- O `autodocs` é global e gera a página de docs a partir do JSDoc e dos tipos.

## 5. Export público

Adicione ao `packages/ui/src/index.ts` o componente e o tipo das props, em ordem alfabética.

## 8. Verificação visual

- Via MCP: chame `stories-preview` com o id da story (`chamada-participanttile--speaking`) e
  abra a URL retornada.
- Ou no Storybook: alterne **claro/escuro** na barra de ferramentas e confira se o painel
  **Accessibility** não tem violações.

## 9. Pronto quando

`pnpm agents:verify` passar e o componente estiver no catálogo da regra `design-system.md`.
