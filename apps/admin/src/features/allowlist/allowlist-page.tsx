import { AllowlistScreen } from '@myrooms/ui';
import { authClient } from '../../shared/api/index';
import { useAllowlist } from './use-allowlist';

/** Liga o estado da allowlist (API) ao painel do design system. */
export function AllowlistPage() {
  const { data: session } = authClient.useSession();
  const { entries, error, busy, invite, remove } = useAllowlist();
  return (
    <AllowlistScreen
      userEmail={session?.user.email ?? ''}
      entries={entries}
      error={error}
      busy={busy}
      onInvite={invite}
      onRemove={remove}
      onSignOut={() => void authClient.signOut()}
    />
  );
}
