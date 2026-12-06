import { resolveAuthStep } from '@myrooms/shared-types';
import { AuthLayout, Intro, LoginPanel, RegisterPanel, TerminalLine } from '@myrooms/ui';
import { type ReactNode, useState } from 'react';
import { authClient } from '../../shared/api/index';
import { useSocialSignIn } from './use-social-sign-in';

/**
 * Porta de entrada do painel: intro → login/registro (só SSO, 1 passo: o admin não guarda
 * chaves E2EE) → `children` para quem tem role=admin.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { data: session, isPending } = authClient.useSession();
  const [introDone, setIntroDone] = useState(false);
  const [view, setView] = useState<'login' | 'register'>('login');
  const { pending, error, signIn } = useSocialSignIn();

  const step = resolveAuthStep({
    introDone,
    user: session?.user ?? null,
    unlocked: false,
    requireAdmin: true,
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
            totalSteps={1}
          />
        )}
      </AuthLayout>
    );
  }

  if (step === 'forbidden') {
    return (
      <AuthLayout>
        <TerminalLine tone="danger" role="alert">
          acesso restrito a administradores
        </TerminalLine>
      </AuthLayout>
    );
  }

  return children;
}
