import { useState } from 'react';
import { Backdrop } from '../backdrop/backdrop';
import { Button } from '../button/button';
import { Card } from '../card/card';
import { ConfirmDialog } from '../dialog/confirm-dialog';
import { Heading } from '../heading/heading';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { Wordmark } from '../wordmark/wordmark';
import { type AllowlistRole, InviteForm, type InviteFormProps } from './invite-form';

export interface AllowlistEntry {
  id: string;
  email: string;
  role: AllowlistRole;
  /** ISO 8601. */
  createdAt: string;
}

export interface AllowlistScreenProps {
  /** E-mail de quem está logado (o próprio admin não pode se remover). */
  userEmail: string;
  /** `null` enquanto carrega. */
  entries: AllowlistEntry[] | null;
  /** Falha ao carregar a lista. */
  error?: string | null | undefined;
  busy: boolean;
  onInvite: InviteFormProps['onInvite'];
  /** Retorna `null` em caso de sucesso, ou a mensagem de erro. */
  onRemove: (id: string) => Promise<string | null>;
  onSignOut: () => void;
}

const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' });

/** Linha da lista: e-mail, papel, data e a ação de remover (ausente para o próprio admin). */
function EntryRow({
  entry,
  isSelf,
  onRemove,
}: {
  entry: AllowlistEntry;
  isSelf: boolean;
  onRemove: () => void;
}) {
  return (
    <li>
      <Card variant="stripe" className="flex items-center gap-4 py-2">
        <span className="flex-1 truncate text-sm text-fg">{entry.email}</span>
        <span className="text-xs text-muted">{`/${entry.role}`}</span>
        <span className="text-xs text-muted">{dateFormat.format(new Date(entry.createdAt))}</span>
        {isSelf ? (
          <span className="text-xs text-muted">você</span>
        ) : (
          <Button variant="link" tone="danger" size="sm" onClick={onRemove}>
            remover
          </Button>
        )}
      </Card>
    </li>
  );
}

/** Painel da allowlist: quem pode criar conta no myrooms. */
export function AllowlistScreen({
  userEmail,
  entries,
  error,
  busy,
  onInvite,
  onRemove,
  onSignOut,
}: AllowlistScreenProps) {
  const [pending, setPending] = useState<AllowlistEntry | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  // Recria o formulário após uma remoção, para não deixar um erro antigo ("já está na lista").
  const [formKey, setFormKey] = useState(0);
  const selfEmail = userEmail.toLowerCase();

  const confirmRemove = async () => {
    if (!pending) {
      return;
    }
    const failure = await onRemove(pending.id);
    setRemoveError(failure);
    setPending(null);
    if (!failure) {
      setFormKey((k) => k + 1);
    }
  };

  return (
    <main className="relative mx-auto flex min-h-screen max-w-3xl flex-col gap-10 px-6 py-10">
      <Backdrop variant="dots" position="fixed" />
      <header className="flex items-end justify-between gap-4">
        <div className="flex items-end gap-3">
          <Heading level={1} prefix={null} className="sr-only">
            myrooms admin
          </Heading>
          <Wordmark mode="loop" size="sm" byline={false} />
          <span className="text-xs lowercase text-muted">/admin</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span>{userEmail}</span>
          <Button variant="link" size="sm" onClick={onSignOut}>
            sair
          </Button>
        </div>
      </header>

      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <Heading level={2}>convidar</Heading>
          <TerminalLine>só e-mails desta lista conseguem criar conta.</TerminalLine>
        </div>
        <InviteForm key={formKey} busy={busy} onInvite={onInvite} />
      </section>

      <section className="flex flex-col gap-4">
        <Heading level={2}>{`allowlist${entries ? ` (${entries.length})` : ''}`}</Heading>
        {error ? (
          <TerminalLine tone="danger" role="alert">
            {error}
          </TerminalLine>
        ) : null}
        {removeError ? (
          <TerminalLine tone="danger" role="alert">
            {removeError}
          </TerminalLine>
        ) : null}
        {entries === null && !error ? <Loading label="carregando..." /> : null}
        {entries?.length === 0 ? <TerminalLine>nenhum e-mail na lista ainda</TerminalLine> : null}
        {entries && entries.length > 0 ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {entries.map((entry) => (
              <EntryRow
                key={entry.id}
                entry={entry}
                isSelf={entry.email === selfEmail}
                onRemove={() => {
                  setRemoveError(null);
                  setPending(entry);
                }}
              />
            ))}
          </ul>
        ) : null}
        <TerminalLine>remover tira o convite; uma conta que já existe continua ativa.</TerminalLine>
      </section>

      <ConfirmDialog
        open={pending !== null}
        title="remover da allowlist"
        description={pending ? `${pending.email} não poderá mais criar conta.` : undefined}
        confirmLabel="remover"
        onCancel={() => setPending(null)}
        onConfirm={() => void confirmRemove()}
      />
    </main>
  );
}
