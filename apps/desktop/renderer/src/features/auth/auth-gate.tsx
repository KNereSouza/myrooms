import { AuthLayout, Intro, LoginPanel, RegisterPanel } from '@myrooms/ui';
import { type ReactNode, useState } from 'react';
import { authClient } from '../../shared/api/index';
import { useCryptoSession } from '../../shared/store/index';
import { PassphraseSetupScreen } from './passphrase-setup-screen';
import { UnlockScreen } from './unlock-screen';
import { useSignOut } from './use-sign-out';
import { useSocialSignIn } from './use-social-sign-in';

/**
 * Porta de entrada do app: intro → login/registro (SSO) → frase-senha (se ainda não há cofre) ou
 * desbloqueio (cofre existe, mas a chave privada não está em memória) → `children`. A chave privada
 * nunca é persistida: reabrir o app pede a frase-senha de novo.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { data: session, isPending, refetch } = authClient.useSession();
  const privateKey = useCryptoSession((s) => s.privateKey);
  const signOut = useSignOut();
  const [introDone, setIntroDone] = useState(false);
  const [view, setView] = useState<'login' | 'register'>('login');
  const { pending, error, signIn } = useSocialSignIn();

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
    return <PassphraseSetupScreen onDone={() => void refetch()} />;
  }

  if (!privateKey) {
    return <UnlockScreen onSignOut={() => void signOut()} />;
  }

  return children;
}
