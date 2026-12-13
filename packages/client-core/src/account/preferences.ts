import { createStore, type StoreApi } from 'zustand/vanilla';

export type ThemePreference = 'sistema' | 'escuro' | 'claro';
export type MotionPreference = 'sistema' | 'sempre';
export type AutoAway = 'desligado' | 5 | 10 | 30;

/** Preferências locais do aparelho (nada vai ao servidor). */
export interface Preferences {
  theme: ThemePreference;
  /** `sempre` reduz as animações mesmo que o sistema não peça. */
  motion: MotionPreference;
  /** Minutos sem atividade até ficar `ausente` sozinho. */
  autoAwayMinutes: AutoAway;
  notifications: boolean;
}

export const DEFAULT_PREFERENCES: Preferences = {
  theme: 'sistema',
  motion: 'sistema',
  autoAwayMinutes: 10,
  notifications: true,
};

/** Chave única no armazenamento do aparelho (`localStorage` no desktop, `AsyncStorage` no mobile). */
export const PREFERENCES_KEY = 'myrooms.preferences.v1';

/** O que usamos de `localStorage` e `AsyncStorage` (os dois cabem aqui). */
export interface StorageLike {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

const THEMES: readonly ThemePreference[] = ['sistema', 'escuro', 'claro'];
const MOTIONS: readonly MotionPreference[] = ['sistema', 'sempre'];
const AUTO_AWAY: readonly AutoAway[] = ['desligado', 5, 10, 30];

function pick<T>(allowed: readonly T[], value: unknown, fallback: T): T {
  return allowed.find((a) => a === value) ?? fallback;
}

/** Lê o que estava salvo; valor ausente ou inválido cai no padrão **daquele campo**. */
export function parsePreferences(raw: string | null): Preferences {
  let value: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      value = parsed as Record<string, unknown>;
    }
  } catch {
    // JSON quebrado: ficam os padrões.
  }
  const d = DEFAULT_PREFERENCES;
  return {
    theme: pick(THEMES, value.theme, d.theme),
    motion: pick(MOTIONS, value.motion, d.motion),
    autoAwayMinutes: pick(AUTO_AWAY, value.autoAwayMinutes, d.autoAwayMinutes),
    notifications: typeof value.notifications === 'boolean' ? value.notifications : d.notifications,
  };
}

export interface PreferencesState {
  preferences: Preferences;
  /** O que estava salvo já foi lido (ou a leitura falhou e ficaram os padrões). */
  loaded: boolean;
  load(): Promise<void>;
  /** Muda e grava. A mudança vale na hora, mesmo que a gravação falhe. */
  update(patch: Partial<Preferences>): Promise<void>;
}

export function createPreferencesStore(storage: StorageLike): StoreApi<PreferencesState> {
  return createStore<PreferencesState>((set, get) => ({
    preferences: DEFAULT_PREFERENCES,
    loaded: false,
    async load() {
      try {
        set({ preferences: parsePreferences(await storage.getItem(PREFERENCES_KEY)) });
      } catch {
        // Sem leitura: segue com os padrões.
      }
      set({ loaded: true });
    },
    async update(patch) {
      const preferences = { ...get().preferences, ...patch };
      set({ preferences });
      try {
        await storage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
      } catch {
        // Sem gravação: vale nesta sessão.
      }
    },
  }));
}
