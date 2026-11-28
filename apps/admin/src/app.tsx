import { AllowlistPage } from './features/allowlist/index';
import { AuthGate } from './features/auth/index';

/** Raiz do painel admin: porta de entrada (intro + SSO) e, para admins, a allowlist. */
export function App() {
  return (
    <AuthGate>
      <AllowlistPage />
    </AuthGate>
  );
}
