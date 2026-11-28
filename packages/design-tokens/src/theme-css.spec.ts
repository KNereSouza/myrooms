import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { colors, THEMES, type ThemeName } from './tokens';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');

/** Extrai as variáveis `--mr-*` de cada bloco do tema no CSS. */
function blockVars(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) {
    throw new Error(`bloco não encontrado: ${selector}`);
  }
  const body = css.slice(start, css.indexOf('}', start));
  const vars: Record<string, string> = {};
  for (const m of body.matchAll(/--mr-([a-z]+):\s*([^;]+);/g)) {
    const [, name, value] = m;
    if (name && value) {
      vars[name] = value.trim();
    }
  }
  return vars;
}

const blocks: [string, ThemeName][] = [
  [':root', 'light'],
  [':root[data-theme="dark"]', 'dark'],
  [':root:not([data-theme="light"])', 'dark'],
];

describe('theme.css', () => {
  it.each(blocks)('bloco %s espelha tokens.ts (%s)', (selector, theme) => {
    expect(blockVars(selector)).toEqual(colors[theme]);
  });
});

describe('contraste (WCAG)', () => {
  it.each(THEMES)('fg, accent, danger e ok passam 4.5:1 sobre bg no tema %s', (theme) => {
    const c = colors[theme];
    for (const token of ['fg', 'accent', 'danger', 'ok'] as const) {
      expect(contrastRatio(c[token], c.bg), `${token}/${theme}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(THEMES)('muted fica acima de 4:1 no tema %s (exceção documentada da marca)', (theme) => {
    const c = colors[theme];
    expect(contrastRatio(c.muted, c.bg)).toBeGreaterThanOrEqual(4);
  });

  it('danger e ok diferem em luminosidade, não só em matiz', () => {
    for (const theme of THEMES) {
      const c = colors[theme];
      expect(contrastRatio(c.danger, c.ok), theme).toBeGreaterThan(1.1);
    }
  });
});
