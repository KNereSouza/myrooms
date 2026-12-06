import { signInErrorMessage } from '@myrooms/shared-types';
import type { AuthProvider } from '@myrooms/ui';
import { useEffect, useState } from 'react';

/** Quanto esperar o retorno do navegador antes de liberar os botões de novo. */
const WAIT_MS = 120_000;

/**
 * SSO pelo navegador do sistema (ADR 008). `requestAuth` abre o provedor no navegador; o retorno
 * chega por deep link e o main avisa por `onAuthenticated` (o `useSession` já escuta) ou por
 * `onAuthError`. Aqui só controlamos "aguardando o navegador" e a mensagem de erro.
 */
export function useSocialSignIn() {
  const [pending, setPending] = useState<AuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const offAuthenticated = window.onAuthenticated(() => setPending(null));
    const offError = window.onAuthError((context) => {
      setPending(null);
      setError(signInErrorMessage(context.message ?? 'erro'));
    });
    return () => {
      offAuthenticated();
      offError();
    };
  }, []);

  useEffect(() => {
    if (!pending) {
      return;
    }
    const timer = setTimeout(() => {
      setPending(null);
      setError('login não concluído. tente de novo.');
    }, WAIT_MS);
    return () => clearTimeout(timer);
  }, [pending]);

  const signIn = async (provider: AuthProvider) => {
    setPending(provider);
    setError(null);
    try {
      await window.requestAuth({ provider });
    } catch (e) {
      setPending(null);
      setError(signInErrorMessage(e instanceof Error ? e.message : 'erro'));
    }
  };

  return { pending, error, signIn };
}
