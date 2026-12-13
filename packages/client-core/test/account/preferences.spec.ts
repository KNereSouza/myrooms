import { describe, expect, it, vi } from 'vitest';
import {
  createPreferencesStore,
  DEFAULT_PREFERENCES,
  PREFERENCES_KEY,
  parsePreferences,
  type StorageLike,
} from '../../src/account/preferences';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const storage: StorageLike & { data: Map<string, string> } = {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
  return storage;
}

describe('parsePreferences', () => {
  it('40. nada salvo: os padrões', () => {
    expect(parsePreferences(null)).toEqual(DEFAULT_PREFERENCES);
    expect(DEFAULT_PREFERENCES).toEqual({
      theme: 'sistema',
      motion: 'sistema',
      autoAwayMinutes: 10,
      notifications: true,
    });
  });

  it('41. JSON quebrado: os padrões', () => {
    expect(parsePreferences('{quebrado')).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences('42')).toEqual(DEFAULT_PREFERENCES);
    expect(parsePreferences('null')).toEqual(DEFAULT_PREFERENCES);
  });

  it('41b. um campo inválido cai no padrão e os demais ficam', () => {
    const parsed = parsePreferences(
      JSON.stringify({ theme: 'xyz', motion: 'sempre', autoAwayMinutes: 30, notifications: false }),
    );

    expect(parsed).toEqual({
      theme: 'sistema',
      motion: 'sempre',
      autoAwayMinutes: 30,
      notifications: false,
    });
  });

  it.each([5, 10, 30, 'desligado'])('aceita autoAwayMinutes %j', (value) => {
    expect(parsePreferences(JSON.stringify({ autoAwayMinutes: value })).autoAwayMinutes).toBe(
      value,
    );
  });

  it.each([7, '10', 0, -1, null])('recusa autoAwayMinutes %j', (value) => {
    expect(parsePreferences(JSON.stringify({ autoAwayMinutes: value })).autoAwayMinutes).toBe(10);
  });

  it('ignora campos desconhecidos', () => {
    const parsed = parsePreferences(JSON.stringify({ theme: 'escuro', extra: 1 }));

    expect(parsed).toEqual({ ...DEFAULT_PREFERENCES, theme: 'escuro' });
    expect('extra' in parsed).toBe(false);
  });
});

describe('createPreferencesStore', () => {
  it('40b. começa nos padrões e carrega o que estava salvo (storage síncrono)', async () => {
    const storage = memoryStorage({ [PREFERENCES_KEY]: JSON.stringify({ theme: 'claro' }) });
    const store = createPreferencesStore(storage);
    expect(store.getState().preferences).toEqual(DEFAULT_PREFERENCES);

    await store.getState().load();

    expect(store.getState().preferences.theme).toBe('claro');
    expect(store.getState().loaded).toBe(true);
  });

  it('40c. também carrega de um storage assíncrono (AsyncStorage do mobile)', async () => {
    const storage: StorageLike = {
      getItem: () => Promise.resolve(JSON.stringify({ motion: 'sempre' })),
      setItem: () => Promise.resolve(),
    };
    const store = createPreferencesStore(storage);

    await store.getState().load();

    expect(store.getState().preferences.motion).toBe('sempre');
  });

  it('42. mudar uma preferência persiste e notifica quem assina', async () => {
    const storage = memoryStorage();
    const store = createPreferencesStore(storage);
    const listener = vi.fn();
    store.subscribe(listener);

    await store.getState().update({ autoAwayMinutes: 'desligado' });

    expect(store.getState().preferences.autoAwayMinutes).toBe('desligado');
    expect(listener).toHaveBeenCalled();
    expect(JSON.parse(storage.data.get(PREFERENCES_KEY) ?? '{}')).toMatchObject({
      autoAwayMinutes: 'desligado',
      theme: 'sistema',
    });
  });

  it('42b. mudanças em sequência acumulam (a segunda não apaga a primeira)', async () => {
    const storage = memoryStorage();
    const store = createPreferencesStore(storage);

    await store.getState().update({ theme: 'escuro' });
    await store.getState().update({ notifications: false });

    expect(JSON.parse(storage.data.get(PREFERENCES_KEY) ?? '{}')).toMatchObject({
      theme: 'escuro',
      notifications: false,
    });
  });

  it('42c. se o storage falhar ao gravar, a preferência vale na sessão e não quebra', async () => {
    const storage: StorageLike = {
      getItem: () => null,
      setItem: () => Promise.reject(new Error('cheio')),
    };
    const store = createPreferencesStore(storage);

    await expect(store.getState().update({ theme: 'claro' })).resolves.toBeUndefined();

    expect(store.getState().preferences.theme).toBe('claro');
  });

  it('42d. se o storage falhar ao ler, ficam os padrões', async () => {
    const storage: StorageLike = {
      getItem: () => Promise.reject(new Error('indisponível')),
      setItem: () => undefined,
    };
    const store = createPreferencesStore(storage);

    await store.getState().load();

    expect(store.getState().preferences).toEqual(DEFAULT_PREFERENCES);
    expect(store.getState().loaded).toBe(true);
  });
});
