import { describe, expect, it } from 'vitest';
import { CIPHER_CHARS } from '../src/brand';
import { LOADING_LABEL, loadingFrame, loadingMotion, typedText } from '../src/text-motion';

describe('loadingFrame', () => {
  it('os pontos repetem de um a três', () => {
    const { dotsEveryTicks, cipherTicks } = loadingMotion;
    // Passos fora da cifra, para ler só os pontos.
    const at = (n: number) => loadingFrame(LOADING_LABEL, cipherTicks + n * dotsEveryTicks).dots;
    expect(new Set([at(0), at(1), at(2)]).size).toBe(3);
    expect(at(3)).toBe(at(0));
  });

  it('fora da janela de cifra o texto é o rótulo', () => {
    const { cipherTicks, cipherEveryTicks } = loadingMotion;
    for (let tick = cipherTicks; tick < cipherEveryTicks; tick++) {
      expect(loadingFrame(LOADING_LABEL, tick).text).toBe(LOADING_LABEL);
    }
  });

  it('cifra até quase tudo no meio da janela e volta ao rótulo', () => {
    const { cipherTicks } = loadingMotion;
    const middle = loadingFrame(LOADING_LABEL, (cipherTicks - 1) / 2).text;
    expect(middle).toHaveLength(LOADING_LABEL.length);
    const changed = [...middle].filter((ch, i) => ch !== LOADING_LABEL[i]).length;
    expect(changed).toBeGreaterThan(LOADING_LABEL.length / 2);
    for (const ch of middle) {
      expect(CIPHER_CHARS + LOADING_LABEL).toContain(ch);
    }
    expect(loadingFrame(LOADING_LABEL, 0).text).toBe(LOADING_LABEL);
    expect(loadingFrame(LOADING_LABEL, cipherTicks - 1).text).toBe(LOADING_LABEL);
  });

  it('o ciclo se repete e o quadro é determinístico', () => {
    const { cipherEveryTicks } = loadingMotion;
    expect(loadingFrame(LOADING_LABEL, 4)).toEqual(loadingFrame(LOADING_LABEL, 4));
    expect(loadingFrame(LOADING_LABEL, 4 + cipherEveryTicks).text).toHaveLength(
      LOADING_LABEL.length,
    );
  });

  it('não mexe em espaços', () => {
    const { cipherTicks } = loadingMotion;
    expect(loadingFrame('a b', (cipherTicks - 1) / 2).text[1]).toBe(' ');
  });
});

describe('typedText', () => {
  it('revela um caractere por intervalo, sem passar do fim', () => {
    expect(typedText('erro', 0, 20)).toBe('');
    expect(typedText('erro', 20, 20)).toBe('e');
    expect(typedText('erro', 59, 20)).toBe('er');
    expect(typedText('erro', 80, 20)).toBe('erro');
    expect(typedText('erro', 10_000, 20)).toBe('erro');
    expect(typedText('erro', -5, 20)).toBe('');
  });

  it('conta caracteres, não unidades UTF-16', () => {
    expect(typedText('ação', 40, 20)).toBe('aç');
  });
});
