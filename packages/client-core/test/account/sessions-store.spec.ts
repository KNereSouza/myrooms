import type { AccountSession } from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { type AccountApi, createSessionsStore } from '../../src/account/sessions-store';
import type { ApiResult } from '../../src/api/api-result';

const make = (id: string, current = false): AccountSession => ({
  id,
  current,
  ipAddress: null,
  userAgent: null,
  createdAt: '2026-12-06T10:00:00.000Z',
  lastSeenAt: '2026-12-06T11:00:00.000Z',
  expiresAt: '2026-12-13T10:00:00.000Z',
});

const ok = <T>(data: T): ApiResult<T> => ({ ok: true, data });
const fail = (status: number | null, code?: string): ApiResult<never> => ({
  ok: false,
  status,
  ...(code ? { code } : {}),
});

function setup(overrides: Partial<AccountApi> = {}) {
  let sessions = [make('a', true), make('b'), make('c')];
  const api: AccountApi = {
    listSessions: vi.fn(() => Promise.resolve(ok(sessions))),
    revokeSession: vi.fn((id: string) => {
      sessions = sessions.filter((s) => s.id !== id);
      return Promise.resolve(ok(null));
    }),
    revokeOthers: vi.fn(() => {
      const revoked = sessions.filter((s) => !s.current).length;
      sessions = sessions.filter((s) => s.current);
      return Promise.resolve(ok({ revoked }));
    }),
    changeVault: vi.fn(() => Promise.resolve(ok(null))),
    ...overrides,
  };
  return { api, store: createSessionsStore(api) };
}

describe('createSessionsStore', () => {
  it('37. load carrega a lista', async () => {
    const { store } = setup();

    await store.getState().load();

    expect(store.getState().sessions.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(store.getState().loaded).toBe(true);
    expect(store.getState().error).toBeNull();
  });

  it('37b. erro vira mensagem e a lista anterior fica', async () => {
    let calls = 0;
    const { store } = setup({
      listSessions: () => {
        calls++;
        return Promise.resolve(calls === 1 ? ok([make('a', true)]) : fail(null));
      },
    });
    await store.getState().load();

    await store.getState().load();

    expect(store.getState().error).toMatch(/conexão/);
    expect(store.getState().sessions.map((s) => s.id)).toEqual(['a']);
  });

  it('37c. a mensagem some quando a carga seguinte dá certo', async () => {
    let calls = 0;
    const { store } = setup({
      listSessions: () => {
        calls++;
        return Promise.resolve(calls === 1 ? fail(500) : ok([make('a', true)]));
      },
    });
    await store.getState().load();
    expect(store.getState().error).not.toBeNull();

    await store.getState().load();

    expect(store.getState().error).toBeNull();
  });

  it('37d. resposta velha não sobrescreve a mais nova (a última carga vence)', async () => {
    const resolvers: Array<(r: ApiResult<AccountSession[]>) => void> = [];
    const { store } = setup({
      listSessions: () => new Promise((resolve) => resolvers.push(resolve)),
    });
    const first = store.getState().load();
    const second = store.getState().load();

    resolvers[1]?.(ok([make('novo', true)]));
    await second;
    resolvers[0]?.(ok([make('velho', true)]));
    await first;

    expect(store.getState().sessions.map((s) => s.id)).toEqual(['novo']);
  });

  it('38. revoke com sucesso recarrega a lista e devolve null', async () => {
    const { store, api } = setup();
    await store.getState().load();

    const error = await store.getState().revoke('b');

    expect(error).toBeNull();
    expect(api.revokeSession).toHaveBeenCalledWith('b');
    expect(store.getState().sessions.map((s) => s.id)).toEqual(['a', 'c']);
  });

  it('38b. revoke recusado pelo servidor devolve a mensagem do erro e não mexe na lista', async () => {
    const { store } = setup({
      revokeSession: () => Promise.resolve(fail(409, 'CANNOT_REVOKE_CURRENT')),
    });
    await store.getState().load();

    const error = await store.getState().revoke('a');

    expect(error).toMatch(/sair/);
    expect(store.getState().sessions).toHaveLength(3);
  });

  it('38c. sessão que já não existe (404): mensagem, e a lista é recarregada para refletir', async () => {
    const { store, api } = setup({
      revokeSession: () => Promise.resolve(fail(404, 'NOT_FOUND')),
    });
    await store.getState().load();

    const error = await store.getState().revoke('zzz');

    expect(error).toMatch(/não existe mais/);
    expect(api.listSessions).toHaveBeenCalledTimes(2);
  });

  it('39. revokeOthers recarrega e devolve quantas foram encerradas', async () => {
    const { store } = setup();
    await store.getState().load();

    const result = await store.getState().revokeOthers();

    expect(result).toEqual({ revoked: 2, error: null });
    expect(store.getState().sessions.map((s) => s.id)).toEqual(['a']);
  });

  it('39b. revokeOthers com falha devolve a mensagem e 0', async () => {
    const { store } = setup({ revokeOthers: () => Promise.resolve(fail(null)) });
    await store.getState().load();

    const result = await store.getState().revokeOthers();

    expect(result.revoked).toBe(0);
    expect(result.error).toMatch(/conexão/);
  });

  it('resposta de sucesso sem corpo na lista não apaga o que já havia', async () => {
    let calls = 0;
    const { store } = setup({
      listSessions: () => {
        calls++;
        return Promise.resolve(calls === 1 ? ok([make('a', true)]) : ok(null));
      },
    });
    await store.getState().load();

    await store.getState().load();

    expect(store.getState().sessions.map((s) => s.id)).toEqual(['a']);
    expect(store.getState().error).toBeNull();
  });

  it('revokeOthers com sucesso sem corpo conta zero', async () => {
    const { store } = setup({ revokeOthers: () => Promise.resolve(ok(null)) });

    expect(await store.getState().revokeOthers()).toEqual({ revoked: 0, error: null });
  });
});
