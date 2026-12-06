import { AccountCard as AccountCardView } from '@myrooms/ui-native';
import { authClient } from '../../shared/api/index';
import { useSignOut } from './use-sign-out';

/** Quem está logado neste aparelho (cartão do design system) + saída. */
export function AccountCard() {
  const { data: session } = authClient.useSession();
  const signOut = useSignOut();
  if (!session?.user) {
    return null;
  }
  return (
    <AccountCardView
      name={session.user.name}
      email={session.user.email}
      onSignOut={() => void signOut()}
    />
  );
}
