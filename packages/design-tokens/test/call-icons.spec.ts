import { describe, expect, it } from 'vitest';
import { CALL_ICON_NAMES, CALL_ICON_SIZE, callIcons } from '../src/call-icons';

describe('callIcons (spec chamadas.md, item 92)', () => {
  it('todos os nomes têm ao menos um caminho SVG não vazio, na grade 24', () => {
    expect(CALL_ICON_SIZE).toBe(24);
    for (const name of CALL_ICON_NAMES) {
      const paths = callIcons[name];
      expect(paths.length, name).toBeGreaterThan(0);
      for (const d of paths) {
        expect(d, name).toMatch(/^M[\d\s.,MmLlHhVvCcAaZz-]+$/);
      }
    }
  });

  it('cada versão riscada é a versão ligada mais o traço diagonal', () => {
    for (const [on, off] of [
      ['microphone', 'microphoneOff'],
      ['camera', 'cameraOff'],
      ['screen', 'screenOff'],
    ] as const) {
      expect(callIcons[off].slice(0, -1)).toEqual(callIcons[on]);
      expect(callIcons[off].at(-1)).toBe('M4 4L20 20');
    }
  });

  it('nenhum ícone repete o desenho de outro', () => {
    const seen = new Set(CALL_ICON_NAMES.map((n) => callIcons[n].join('|')));
    expect(seen.size).toBe(CALL_ICON_NAMES.length);
  });
});
