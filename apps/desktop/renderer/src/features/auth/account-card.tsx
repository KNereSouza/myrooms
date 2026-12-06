import { Button, Card, Heading, TerminalLine } from '@myrooms/ui';
import { authClient } from '../../shared/api/index';
import { useSignOut } from './use-sign-out';

/** Quem está logado neste aparelho, estado do cofre e `[sair]`. */
export function AccountCard() {
  const { data: session } = authClient.useSession();
  const signOut = useSignOut();
  if (!session?.user) {
    return null;
  }
  return (
    <Card className="flex w-full max-w-sm flex-col gap-3">
      <Heading level={2}>conta</Heading>
      <div className="flex flex-col gap-1">
        <p className="font-mono text-sm text-fg">{session.user.name}</p>
        <p className="font-mono text-xs text-muted">{session.user.email}</p>
      </div>
      <TerminalLine tone="ok">chaves desbloqueadas neste aparelho</TerminalLine>
      <div>
        <Button variant="link" tone="danger" onClick={() => void signOut()}>
          sair
        </Button>
      </div>
    </Card>
  );
}
