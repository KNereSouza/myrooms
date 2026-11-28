import { Loading, TerminalLine } from '@myrooms/ui';
import { AllowlistPage } from './features/allowlist/index';
import { LoginScreen } from './features/auth/index';
import { authClient } from './shared/api/index';

export function App() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) return <Loading className="p-6" />;
  if (!session) return <LoginScreen />;
  if (session.user.role !== 'admin') {
    return (
      <TerminalLine tone="danger" role="alert" className="p-6">
        acesso restrito a administradores
      </TerminalLine>
    );
  }
  return <AllowlistPage />;
}
