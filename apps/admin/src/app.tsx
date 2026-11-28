import { AllowlistPage } from './features/allowlist/index';
import { AuthGate } from './features/auth/index';

export function App() {
  return (
    <AuthGate>
      <AllowlistPage />
    </AuthGate>
  );
}
