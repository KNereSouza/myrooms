import { resolveAuthStep, signInErrorMessage } from '@myrooms/shared-types';
import {
  AuthLayout,
  type AuthProvider,
  Intro,
  LoginPanel,
  RegisterPanel,
} from '@myrooms/ui-native';
import { type ReactNode, useState } from 'react';
import { authClient } from '../../shared/api/index';
import { useCryptoSession } from '../../shared/store/index';
import { PassphraseSetupScreen } from './passphrase-setup-screen';
import { UnlockScreen } from './unlock-screen';
import { useSignOut } from './use-sign-out';

/**
 * Intro → login/registro (SSO) → frase-senha (sem cofre) ou desbloqueio (cofre existe, chave privada
 * fora da memória) → `children`.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { data: session, isPending, refetch } = authClient.useSession();
  const privateKey = useCryptoSession((s) => s.privateKey);
  const signOut = useSignOut();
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

  const step = resolveAuthStep({
    introDone,
    user: session?.user ?? null,
    unlocked: privateKey !== null,
  });

  if (step === 'intro') {
    return <Intro ready={!isPending} onDone={() => setIntroDone(true)} />;
  }

  if (step === 'sign-in') {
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

  if (step === 'passphrase-setup') {
    return <PassphraseSetupScreen onDone={() => void refetch()} />;
  }

  if (step === 'unlock') {
    return <UnlockScreen onSignOut={() => void signOut()} />;
  }

  return children;
}
