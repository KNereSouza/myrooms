import { authClient } from '../../shared/api/index';
import { useCryptoSession } from '../../shared/store/index';

/**
 * Sair: tira a chave privada da memória **antes** de encerrar a sessão, para que ela não fique
 * carregada se outra pessoa entrar neste aparelho.
 */
export function useSignOut(): () => Promise<void> {
  const setPrivateKey = useCryptoSession((s) => s.setPrivateKey);
  return async () => {
    setPrivateKey(null);
    await authClient.signOut();
  };
}
