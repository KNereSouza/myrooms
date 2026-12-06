import { Button } from '../button/button';
import { Card } from '../card/card';
import { Heading } from '../heading/heading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface AccountCardProps {
  name: string;
  email: string;
  onSignOut: () => void;
}

/** Quem está logado neste aparelho, estado do cofre e `[sair]`. */
export function AccountCard({ name, email, onSignOut }: AccountCardProps) {
  return (
    <Card className="flex w-full max-w-sm flex-col gap-3">
      <Heading level={2}>conta</Heading>
      <div className="flex flex-col gap-1">
        <p className="font-mono text-sm text-fg">{name}</p>
        <p className="font-mono text-xs text-muted">{email}</p>
      </div>
      <TerminalLine tone="ok">chaves desbloqueadas neste aparelho</TerminalLine>
      <div>
        <Button variant="link" tone="danger" onClick={onSignOut}>
          sair
        </Button>
      </div>
    </Card>
  );
}
