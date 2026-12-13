import { accountErrorMessage, type ChangeVaultInput } from '@myrooms/shared-types';
import type { ApiResult } from '../api/api-result';

/**
 * O que a troca de frase usa: busca o cofre, recifra (no app, `changePassphrase` do crypto-core) e
 * envia. Injetado para a regra rodar igual no desktop e no mobile e ser testada sem rede nem KDF.
 */
export interface ChangeVaultDeps<V> {
  loadVault(): Promise<V | null>;
  change(current: string, next: string, vault: V): Promise<ChangeVaultInput>;
  send(input: ChangeVaultInput): Promise<ApiResult<null>>;
}

const GENERIC = 'não foi possível agora. tente de novo.';

/** Erro da regra de frase (atual errada, fraca, igual): a mensagem já vem na voz da marca. */
function isPassphraseError(error: unknown): error is Error {
  return error instanceof Error && error.name === 'PassphraseChangeError';
}

/**
 * Troca a frase-senha de ponta a ponta. Devolve `null` se deu certo, ou a mensagem para a tela. A
 * chave privada não muda, então quem já está desbloqueado segue desbloqueado.
 */
export async function changeVaultFlow<V>(
  deps: ChangeVaultDeps<V>,
  input: { current: string; next: string },
): Promise<string | null> {
  let vault: V | null;
  try {
    vault = await deps.loadVault();
  } catch {
    return GENERIC;
  }
  if (vault === null) {
    return GENERIC;
  }
  let changed: ChangeVaultInput;
  try {
    changed = await deps.change(input.current, input.next, vault);
  } catch (error) {
    return isPassphraseError(error) ? error.message : GENERIC;
  }
  const result = await deps.send(changed);
  return result.ok ? null : accountErrorMessage(result);
}
