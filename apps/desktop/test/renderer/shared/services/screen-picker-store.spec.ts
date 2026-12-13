import { describe, expect, it, vi } from 'vitest';
import { createScreenPickerStore } from '../../../../renderer/src/shared/services/screen-picker-store';

const sources = [
  {
    id: 'screen:1:0',
    name: 'Tela 1',
    displayId: '1',
    thumbnailDataUrl: 'data:a',
    appIconDataUrl: null,
  },
  {
    id: 'window:7:0',
    name: 'Navegador',
    displayId: '',
    thumbnailDataUrl: 'data:b',
    appIconDataUrl: null,
  },
];

/** Spec `chamadas.md`, itens 60 e 61: o seletor lista fontes do main e devolve a escolha (ou o cancelamento). */
function setup(list = vi.fn(() => Promise.resolve(sources))) {
  const store = createScreenPickerStore(list);
  return { store, list };
}

describe('createScreenPickerStore', () => {
  it('60. abre o seletor, lista telas e janelas e mostra nome, tipo e miniatura', async () => {
    const { store, list } = setup();

    const answer = store.getState().request();
    await vi.waitFor(() => expect(store.getState().loading).toBe(false));

    expect(list).toHaveBeenCalledWith({ types: ['screen', 'window'] });
    expect(store.getState()).toMatchObject({ open: true });
    expect(store.getState().sources).toEqual([
      { id: 'screen:1:0', name: 'Tela 1', kind: 'screen', thumbnail: 'data:a' },
      { id: 'window:7:0', name: 'Navegador', kind: 'window', thumbnail: 'data:b' },
    ]);
    store.getState().cancel();
    await answer;
  });

  it('enquanto procura, aparece carregando', () => {
    const { store } = setup(vi.fn(() => new Promise<never>(() => undefined)));

    void store.getState().request();

    expect(store.getState()).toMatchObject({ open: true, loading: true, sources: [] });
  });

  it('60. escolher devolve o id da fonte e fecha', async () => {
    const { store } = setup();
    const answer = store.getState().request();
    await vi.waitFor(() => expect(store.getState().loading).toBe(false));

    store.getState().pick('window:7:0');

    expect(await answer).toBe('window:7:0');
    expect(store.getState()).toMatchObject({ open: false, sources: [] });
  });

  it('cancelar devolve null e fecha', async () => {
    const { store } = setup();
    const answer = store.getState().request();

    store.getState().cancel();

    expect(await answer).toBeNull();
    expect(store.getState().open).toBe(false);
  });

  it('não conseguiu listar: lista vazia, sem lançar', async () => {
    const { store } = setup(vi.fn(() => Promise.reject(new Error('boom'))));
    const answer = store.getState().request();
    await vi.waitFor(() => expect(store.getState().loading).toBe(false));

    expect(store.getState().sources).toEqual([]);
    store.getState().cancel();
    await answer;
  });

  it('um pedido novo cancela o que estava aberto', async () => {
    const { store } = setup();
    const first = store.getState().request();
    const second = store.getState().request();

    expect(await first).toBeNull();
    store.getState().pick('screen:1:0');
    expect(await second).toBe('screen:1:0');
  });

  it('uma lista que chega depois de fechar não reabre nada', async () => {
    let finish: (value: typeof sources) => void = () => undefined;
    const { store } = setup(
      vi.fn(
        () =>
          new Promise<typeof sources>((resolve) => {
            finish = resolve;
          }),
      ),
    );
    const answer = store.getState().request();
    store.getState().cancel();
    await answer;

    finish(sources);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(store.getState()).toMatchObject({ open: false, sources: [] });
  });
});
