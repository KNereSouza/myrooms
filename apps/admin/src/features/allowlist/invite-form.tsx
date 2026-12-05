import type { Role } from '@myrooms/shared-types';
import { Button, ChipGroup, Input, TerminalLine } from '@myrooms/ui';
import { type FormEvent, useState } from 'react';

const ROLE_OPTIONS = [
  { value: 'user', label: 'user' },
  { value: 'admin', label: 'admin' },
] as const;

interface InviteFormProps {
  busy: boolean;
  /** Retorna `null` em caso de sucesso, ou a mensagem de erro. */
  onInvite: (input: { email: string; role: Role }) => Promise<string | null>;
}

/** Formulário de convite: e-mail + papel. Limpa o campo e confirma em `ok` ao convidar. */
export function InviteForm({ busy, onInvite }: InviteFormProps) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('user');
  const [error, setError] = useState<string | null>(null);
  const [invited, setInvited] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setInvited(null);
    const failure = await onInvite({ email, role });
    setError(failure);
    if (!failure) {
      setInvited(email.trim().toLowerCase());
      setEmail('');
    }
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <Input
            label="e-mail"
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
        <ChipGroup label="papel" options={ROLE_OPTIONS} value={role} onChange={setRole} />
        <Button type="submit" disabled={busy || email.trim() === ''}>
          convidar
        </Button>
      </div>
      {invited ? <TerminalLine tone="ok">{`${invited} pode criar conta`}</TerminalLine> : null}
    </form>
  );
}
