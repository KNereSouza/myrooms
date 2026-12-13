import type { ChangeVaultInput } from '@myrooms/shared-types';
import { describe, expect, it, vi } from 'vitest';
import { changeVaultFlow } from '../../src/account/change-vault-flow';
import type { ApiResult } from '../../src/api/api-result';

interface Vault {
  encryptedPrivateKey: string;
}
const VAULT: Vault = { encryptedPrivateKey: 'AAAA' };
const NEXT: ChangeVaultInput = {
  currentEncryptedPrivateKey: 'AAAA',
  encryptedPrivateKey: 'BBBB',
  keySalt: 'CCCC',
  keyParams: 'pbkdf2-sha256$600000',
};

function setup(
  over: {
    loadVault?: () => Promise<Vault | null>;
    change?: (c: string, n: string, v: Vault) => Promise<ChangeVaultInput>;
    send?: (i: ChangeVaultInput) => Promise<ApiResult<null>>;
  } = {},
) {
  const deps = {
    loadVault: vi.fn(over.loadVault ?? (() => Promise.resolve(VAULT))),
    change: vi.fn(over.change ?? (() => Promise.resolve(NEXT))),
    send: vi.fn(over.send ?? (() => Promise.resolve({ ok: true as const, data: null }))),
  };
  return { deps, run: () => changeVaultFlow(deps, { current: 'velha', next: 'nova' }) };
}

describe('changeVaultFlow', () => {
  it('troca: lê o cofre, recifra com a frase nova, envia, e devolve null', async () => {
    const { deps, run } = setup();

    expect(await run()).toBeNull();
    expect(deps.change).toHaveBeenCalledWith('velha', 'nova', VAULT);
    expect(deps.send).toHaveBeenCalledWith(NEXT);
  });

  it('sem cofre no servidor: mensagem e nada é enviado', async () => {
    const { deps, run } = setup({ loadVault: () => Promise.resolve(null) });

    expect(await run()).toMatch(/não foi possível/);
    expect(deps.change).not.toHaveBeenCalled();
    expect(deps.send).not.toHaveBeenCalled();
  });

  it('falha ao ler o cofre (rede): mensagem e nada é enviado', async () => {
    const { deps, run } = setup({ loadVault: () => Promise.reject(new Error('offline')) });

    expect(await run()).toMatch(/não foi possível/);
    expect(deps.send).not.toHaveBeenCalled();
  });

  it('erro da regra de frase (atual errada, fraca, igual): devolve a mensagem dele, sem enviar', async () => {
    const failure = Object.assign(new Error('frase-senha atual incorreta'), {
      name: 'PassphraseChangeError',
    });
    const { deps, run } = setup({ change: () => Promise.reject(failure) });

    expect(await run()).toBe('frase-senha atual incorreta');
    expect(deps.send).not.toHaveBeenCalled();
  });

  it('erro inesperado ao recifrar: mensagem genérica, sem vazar o erro', async () => {
    const { run } = setup({ change: () => Promise.reject(new Error('segredo interno')) });

    expect(await run()).toBe('não foi possível agora. tente de novo.');
  });

  it('o servidor recusa (409 outro aparelho trocou): mensagem do código', async () => {
    const { run } = setup({
      send: () => Promise.resolve({ ok: false, status: 409, code: 'VAULT_CHANGED' }),
    });

    expect(await run()).toMatch(/outro aparelho/);
  });

  it('sem rede ao enviar: mensagem de conexão', async () => {
    const { run } = setup({ send: () => Promise.resolve({ ok: false, status: null }) });

    expect(await run()).toMatch(/conexão/);
  });
});
