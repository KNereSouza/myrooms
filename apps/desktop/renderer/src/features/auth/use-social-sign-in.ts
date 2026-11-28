import { signInErrorMessage } from '@myrooms/shared-types';
import type { AuthProvider } from '@myrooms/ui';
import { useEffect, useState } from 'react';
import { authClient } from '../../shared/api/index';

/** SSO por redirecionamento. Erros voltam no `?error=` da URL de callback. */
export function useSocialSignIn() {
  const [pending, setPending] = useState<AuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('error');
    if (!code) {
      return;
    }
    setError(signInErrorMessage(code));
    url.searchParams.delete('error');
    window.history.replaceState(null, '', url);
  }, []);

  const signIn = async (provider: AuthProvider) => {
    setPending(provider);
    setError(null);
    const here = window.location.href.split('?')[0] ?? window.location.href;
    const { error: failure } = await authClient.signIn.social({
      provider,
      callbackURL: here,
      errorCallbackURL: here,
    });
    if (failure) {
      setPending(null);
      setError(signInErrorMessage(failure.code ?? failure.message ?? 'erro'));
    }
  };

  return { pending, error, signIn };
}
