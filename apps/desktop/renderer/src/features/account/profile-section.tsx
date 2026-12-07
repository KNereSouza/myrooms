import { AccountCard as AccountCardView } from '@myrooms/ui';
import { useSession } from '../../shared/api/index';
import { useSignOut } from '../auth/index';

/** Quem está logado neste aparelho + saída. */
export function ProfileSection() {
  const { user } = useSession();
  const signOut = useSignOut();
  if (!user) {
    return null;
  }
  return <AccountCardView name={user.name} email={user.email} onSignOut={() => void signOut()} />;
}
