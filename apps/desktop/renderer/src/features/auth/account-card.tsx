import { Button, Card, Heading, TerminalLine } from '@myrooms/ui';
import { useSession } from '../../shared/api/index';
import { useSignOut } from './use-sign-out';

/** Quem está logado neste aparelho, estado do cofre e `[sair]`. */
export function AccountCard() {
  const { user } = useSession();
  const signOut = useSignOut();
  if (!user) {
    return null;
  }
  return (
    <Card className="flex w-full max-w-sm flex-col gap-3">
      <Heading level={2}>conta</Heading>
      <div className="flex flex-col gap-1">
        <p className="font-mono text-sm text-fg">{user.name}</p>
        <p className="font-mono text-xs text-muted">{user.email}</p>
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
