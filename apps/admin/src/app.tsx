import { AllowlistPage } from './features/allowlist/index';
import { LoginScreen } from './features/auth/index';
import { authClient } from './shared/api/index';

export function App() {
  const { data: session, isPending } = authClient.useSession();

  if (isPending) return <p className="p-6 text-zinc-400">Carregando…</p>;
  if (!session) return <LoginScreen />;
  if (session.user.role !== 'admin') {
    return <p className="p-6 text-red-400">Acesso restrito a administradores.</p>;
  }
  return <AllowlistPage />;
}
