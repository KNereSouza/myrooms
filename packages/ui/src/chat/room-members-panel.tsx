import { useState } from 'react';
import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { Button } from '../button/button';
import { Card } from '../card/card';
import { ConfirmDialog } from '../dialog/confirm-dialog';
import { Heading } from '../heading/heading';
import { TerminalLine } from '../terminal-line/terminal-line';
import type { PersonOption } from './new-room-form';

export interface RoomMemberRow extends PersonOption {
  owner: boolean;
}

export interface RoomMembersPanelProps {
  members: RoomMemberRow[];
  /** Amigos que ainda não estão na sala (quem gerencia pode adicionar). */
  candidates: PersonOption[];
  /** Só quem criou o grupo gerencia os membros. */
  canManage: boolean;
  /** Mínimo de pessoas do grupo: com esse tanto, ninguém pode ser removido. */
  minMembers?: number | undefined;
  /** Troca a lista **completa** de membros. Devolve `null` se deu certo, ou o texto do erro. */
  onChange: (memberIds: string[]) => Promise<string | null>;
  /** Exclui o grupo para todos (só o admin vê o botão). Devolve `null` se deu certo, ou o texto do erro. */
  onDelete?: (() => Promise<string | null>) | undefined;
}

/** Quem está na sala. Quem criou o grupo adiciona e remove; toda mudança troca a chave da sala. */
export function RoomMembersPanel({
  members,
  candidates,
  canManage,
  minMembers = 2,
  onChange,
  onDelete,
}: RoomMembersPanelProps) {
  const [removing, setRemoving] = useState<RoomMemberRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ids = members.map((m) => m.id);
  const atMinimum = members.length <= minMembers;

  const apply = async (next: string[]) => {
    setBusy(true);
    setError(await onChange(next));
    setBusy(false);
  };

  return (
    <section className="flex flex-col gap-4">
      <Heading level={2}>{`membros (${members.length})`}</Heading>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {members.map((m) => (
          <li key={m.id}>
            <Card variant="stripe" className="flex items-center gap-3 py-2">
              <AsciiAvatar seed={m.id} name={m.name} size="sm" />
              <span className="flex-1 truncate text-sm text-fg">{m.name}</span>
              {m.owner ? <span className="text-xs text-muted">[admin]</span> : null}
              {canManage && !m.owner && !atMinimum ? (
                <Button variant="link" size="sm" disabled={busy} onClick={() => setRemoving(m)}>
                  remover
                </Button>
              ) : null}
            </Card>
          </li>
        ))}
      </ul>
      {canManage && atMinimum ? (
        <TerminalLine>{`um grupo precisa de pelo menos ${minMembers} pessoas.`}</TerminalLine>
      ) : null}
      {canManage ? (
        <div className="flex flex-col gap-2">
          <Heading level={3}>adicionar</Heading>
          {candidates.length === 0 ? (
            <TerminalLine>todos os seus amigos já estão aqui.</TerminalLine>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {candidates.map((c) => (
                <li key={c.id} className="flex items-center gap-3 text-sm text-fg">
                  <span className="flex-1 truncate">{c.name}</span>
                  <Button
                    variant="link"
                    size="sm"
                    disabled={busy}
                    onClick={() => void apply([...ids, c.id])}
                  >
                    adicionar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {canManage && onDelete ? (
        <div>
          <Button
            variant="link"
            size="sm"
            tone="danger"
            disabled={busy}
            onClick={() => setDeleting(true)}
          >
            excluir grupo
          </Button>
        </div>
      ) : null}
      {error ? (
        <TerminalLine tone="danger" role="alert">
          {error}
        </TerminalLine>
      ) : null}
      <ConfirmDialog
        open={removing !== null}
        title="remover da sala"
        description={`tem certeza? ${removing?.name ?? ''} deixa de ver a sala, e a chave dela é trocada: o que for escrito daqui em diante essa pessoa não lê.`}
        confirmLabel="remover"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const target = removing;
          setRemoving(null);
          if (target) {
            void apply(ids.filter((id) => id !== target.id));
          }
        }}
      />
      <ConfirmDialog
        open={deleting}
        title="excluir grupo"
        description="tem certeza? o grupo, as mensagens e as chaves somem para todo mundo. não dá para desfazer."
        confirmLabel="excluir"
        onCancel={() => setDeleting(false)}
        onConfirm={() => {
          setDeleting(false);
          setBusy(true);
          void onDelete?.().then((message) => {
            setError(message);
            setBusy(false);
          });
        }}
      />
    </section>
  );
}
