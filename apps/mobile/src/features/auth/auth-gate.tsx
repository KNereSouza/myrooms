import { signInErrorMessage } from '@myrooms/shared-types';
import {
  AuthLayout,
  type AuthProvider,
  Intro,
  LoginPanel,
  RegisterPanel,
} from '@myrooms/ui-native';
import { type ReactNode, useState } from 'react';
import { authClient } from '../../shared/api/index';
import { PinSetupScreen } from './pin-setup-screen';

/** Intro → login/registro (SSO) → PIN mestre (se ainda não há chaves) → `children`. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { data: session, isPending, refetch } = authClient.useSession();
  const [introDone, setIntroDone] = useState(false);
  const [view, setView] = useState<'login' | 'register'>('login');
  const [pending, setPending] = useState<AuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (provider: AuthProvider) => {
    setPending(provider);
    setError(null);
    try {
      // O plugin Expo abre o navegador do sistema e volta pelo deep link `myrooms://`.
      const { error: failure } = await authClient.signIn.social({ provider, callbackURL: '/' });
      if (failure) {
        setError(signInErrorMessage(failure.code ?? failure.message ?? 'erro'));
      }
    } catch (e) {
      // Falha antes da resposta do servidor (rede, navegador do sistema): não deixa o botão preso.
      setError(signInErrorMessage(e instanceof Error ? e.message : 'erro'));
    } finally {
      setPending(null);
    }
  };

  if (!introDone) {
    return <Intro ready={!isPending} onDone={() => setIntroDone(true)} />;
  }

  if (!session?.user) {
    return (
      <AuthLayout key={view}>
        {view === 'login' ? (
          <LoginPanel
            onProvider={(p) => void signIn(p)}
            onCreateAccount={() => setView('register')}
            pending={pending}
            error={error}
          />
        ) : (
          <RegisterPanel
            onProvider={(p) => void signIn(p)}
            onBack={() => setView('login')}
            pending={pending}
            error={error}
          />
        )}
      </AuthLayout>
    );
  }

  if (!session.user.publicKey) {
    return <PinSetupScreen onDone={() => void refetch()} />;
  }

  return children;
}
