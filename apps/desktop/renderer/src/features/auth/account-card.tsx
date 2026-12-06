import { AccountCard as AccountCardView } from '@myrooms/ui';
import { useSession } from '../../shared/api/index';
import { useSignOut } from './use-sign-out';

/** Quem está logado neste aparelho (cartão do design system) + saída. */
export function AccountCard() {
  const { user } = useSession();
  const signOut = useSignOut();
  if (!user) {
    return null;
  }
  return <AccountCardView name={user.name} email={user.email} onSignOut={() => void signOut()} />;
}
