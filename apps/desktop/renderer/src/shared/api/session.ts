import { useCallback, useEffect, useState } from 'react';
import type { SessionUser } from '../../../../main/bridge-types';

interface SessionState {
  user: SessionUser | null;
  /** Primeira leitura da sessão ainda em andamento. */
  isPending: boolean;
  /** Lê a sessão de novo (ex.: depois de criar o cofre, para enxergar `publicKey`). */
  refetch: () => Promise<void>;
}

/**
 * Sessão do usuário. Quem a guarda é o processo main (plugin Electron); o renderer só lê pelas
 * pontes e acompanha mudanças (`onUserUpdated`, `onAuthenticated`). Nada de cookie ou token aqui.
 */
export function useSession(): SessionState {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [isPending, setIsPending] = useState(true);

  const refetch = useCallback(async () => {
    try {
      setUser(await window.getUser());
    } catch {
      setUser(null);
    } finally {
      setIsPending(false);
    }
  }, []);

  useEffect(() => {
    void refetch();
    const offAuthenticated = window.onAuthenticated((next) => setUser(next));
    const offUpdated = window.onUserUpdated((next) => setUser(next));
    return () => {
      offAuthenticated();
      offUpdated();
    };
  }, [refetch]);

  return { user, isPending, refetch };
}
