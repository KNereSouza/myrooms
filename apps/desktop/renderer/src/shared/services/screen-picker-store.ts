import type { ScreenSource } from '@myrooms/ui';
import { createStore } from 'zustand/vanilla';
import type { CaptureSource, GetSourcesOptions } from '../../../../main/bridge-types';

export interface ScreenPickerState {
  open: boolean;
  loading: boolean;
  sources: ScreenSource[];
  /** Abre o seletor e espera: o id da fonte escolhida, ou `null` se cancelou. */
  request(): Promise<string | null>;
  pick(id: string): void;
  cancel(): void;
}

const kindOf = (source: CaptureSource): ScreenSource['kind'] =>
  source.id.startsWith('screen:') ? 'screen' : 'window';

/** O seletor de tela: pede as fontes ao main e devolve a escolha (ou o cancelamento) a quem pediu. */
export function createScreenPickerStore(
  getSources: (options: GetSourcesOptions) => Promise<CaptureSource[]>,
) {
  let answer: ((id: string | null) => void) | null = null;
  let generation = 0;

  return createStore<ScreenPickerState>((set) => {
    const finish = (id: string | null) => {
      generation += 1;
      const resolve = answer;
      answer = null;
      set({ open: false, loading: false, sources: [] });
      resolve?.(id);
    };

    return {
      open: false,
      loading: false,
      sources: [],

      request() {
        answer?.(null);
        generation += 1;
        const mine = generation;
        set({ open: true, loading: true, sources: [] });
        void getSources({ types: ['screen', 'window'] })
          .catch((): CaptureSource[] => [])
          .then((list) => {
            if (mine === generation) {
              set({
                loading: false,
                sources: list.map((s) => ({
                  id: s.id,
                  name: s.name,
                  kind: kindOf(s),
                  thumbnail: s.thumbnailDataUrl,
                })),
              });
            }
          });
        return new Promise((resolve) => {
          answer = resolve;
        });
      },

      pick: (id) => finish(id),
      cancel: () => finish(null),
    };
  });
}
