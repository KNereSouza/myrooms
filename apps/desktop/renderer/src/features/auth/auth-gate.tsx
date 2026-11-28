import { AuthLayout, Intro, LoginPanel, RegisterPanel } from '@myrooms/ui';
import { type ReactNode, useState } from 'react';
import { authClient } from '../../shared/api/index';
import { PinSetupScreen } from './pin-setup-screen';
import { useSocialSignIn } from './use-social-sign-in';

/**
 * Porta de entrada do app: intro → login/registro (SSO) → PIN mestre (se ainda não há
 * chaves) → `children`. Registro e login usam o mesmo SSO; quem chega sem `publicKey`
 * cai no passo 2 (PIN).
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { data: session, isPending, refetch } = authClient.useSession();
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
    return <PinSetupScreen onDone={() => void refetch()} />;
  }

  return children;
}
