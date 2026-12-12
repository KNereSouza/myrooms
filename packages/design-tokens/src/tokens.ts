/**
 * Tokens do design system do myrooms — fonte única de verdade.
 *
 * Derivados da identidade visual "kneresz" (monocromática, monoespaçada, quadrada, sem
 * sombras). Este módulo é puro TS, sem DOM/RN, para ser consumido por web (via `theme.css`)
 * e React Native (via o objeto `tokens`). Ao mudar um valor aqui, atualize `theme.css` —
 * o teste `theme-css.spec.ts` falha se os dois divergirem.
 */

export const THEMES = ['light', 'dark'] as const;
export type ThemeName = (typeof THEMES)[number];

/** Preferência do usuário: um tema fixo ou seguir o sistema operacional. */
export type ThemePreference = ThemeName | 'system';

export type ColorToken = 'bg' | 'fg' | 'muted' | 'border' | 'accent' | 'danger' | 'ok' | 'notify';

export const colors: Record<ThemeName, Record<ColorToken, string>> = {
  light: {
    bg: '#f5f5f5',
    fg: '#1a1a1a',
    muted: '#737373',
    border: '#d4d4d4',
    accent: '#404040',
    danger: '#b91c1c',
    ok: '#15803d',
    notify: '#b45309',
  },
  dark: {
    bg: '#0a0a0a',
    fg: '#e5e5e5',
    muted: '#737373',
    border: '#2a2a2a',
    accent: '#a3a3a3',
    danger: '#f87171',
    ok: '#4ade80',
    notify: '#fbbf24',
  },
};

/** Para que serve cada cor. Documentação viva: reaproveitada pelo Storybook. */
export const colorUsage: Record<ColorToken, string> = {
  bg: 'Fundo de página, cards, modais e inputs. Sempre sólido; backdrop de modal = bg a 80%.',
  fg: 'Texto primário, nomes em negrito e a borda de um controle em hover/foco/ativo.',
  muted:
    'Texto secundário: datas, legendas, placeholders, links antes do hover, linhas de status. ' +
    'Contraste ~4.3:1 — prefira 14px+ e papéis secundários.',
  border: 'O único hairline (1px): cards, inputs, divisores, tiles de avatar.',
  accent: 'Destino de hover de links para conteúdo interno. Nunca preenchimento nem anel de foco.',
  danger:
    'EXTENSÃO myrooms. Ações destrutivas (sair/encerrar chamada, excluir), erros e falha de ' +
    'verificação E2EE. Só texto/borda, nunca preenchimento; sempre com rótulo textual.',
  ok:
    'EXTENSÃO myrooms. Conectado, E2EE verificado, microfone aberto/falando. Só texto/borda, ' +
    'nunca preenchimento; sempre com rótulo textual.',
  notify:
    'EXTENSÃO myrooms. Mensagem nova ou não lida (o `*` das listas e os contadores). Só ' +
    'texto/borda, nunca preenchimento; sempre acompanhada de símbolo ou número, nunca só a cor.',
};

export const fontFamily = {
  mono: '"Space Mono", ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace',
} as const;

export const fontWeight = { regular: 400, bold: 700 } as const;

/** Escala tipográfica (px). Pequena de propósito: UI em 12–14px, títulos até 20px. */
export const fontSize = {
  '2xs': 10,
  xs: 12,
  sm: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
} as const;

export const lineHeight = { ascii: 1.1, tight: 1.25, snug: 1.4, body: 1.7 } as const;

/** Grade de 4px (a mesma do Tailwind). Valores em px. */
export const spacing = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32, 12: 48 } as const;

/** Cantos quadrados são inegociáveis. */
export const radius = 0;

export const borderWidth = { hairline: 1, stripe: 2 } as const;

/** Duração em ms. Sem spring, sem bounce. */
export const motion = {
  fast: 150,
  base: 200,
  slow: 300,
  typing: 35,
  cursorBlink: 530,
  easing: 'ease-out',
} as const;

/** Opacidade de controles desabilitados e do backdrop de modais. */
export const opacity = { disabled: 0.3, backdrop: 0.8, placeholder: 0.5 } as const;

export const tokens = {
  colors,
  colorUsage,
  fontFamily,
  fontWeight,
  fontSize,
  lineHeight,
  spacing,
  radius,
  borderWidth,
  motion,
  opacity,
} as const;

export type Tokens = typeof tokens;
