import { type FormEvent, useState } from 'react';
import { Button } from '../button/button';
import { Input } from '../input/input';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface FriendRequestFormProps {
  /** Retorna `null` em caso de sucesso, ou a mensagem de erro. */
  onRequest: (email: string) => Promise<string | null>;
}

/** Pedir amizade por e-mail. Limpa o campo e confirma em `ok` quando o pedido sai. */
export function FriendRequestForm({ onRequest }: FriendRequestFormProps) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setSentTo(null);
    const failure = await onRequest(email);
    setBusy(false);
    setError(failure);
    if (!failure) {
      setSentTo(email.trim().toLowerCase());
      setEmail('');
    }
  };

  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => void submit(e)} noValidate>
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <Input
            label="adicionar por e-mail"
            type="email"
            autoComplete="off"
            placeholder="pessoa@exemplo.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            error={error ?? undefined}
          />
        </div>
        <Button type="submit" disabled={busy || email.trim() === ''}>
          pedir
        </Button>
      </div>
      {sentTo ? <TerminalLine tone="ok">{`pedido enviado para ${sentTo}`}</TerminalLine> : null}
    </form>
  );
}
