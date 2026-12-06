import { useState } from 'react';
import { AsciiAvatar } from '../ascii-avatar/ascii-avatar';
import { Button } from '../button/button';
import { Card } from '../card/card';
import { ChipGroup } from '../chip/chip';
import { ConfirmDialog } from '../dialog/confirm-dialog';
import { Heading } from '../heading/heading';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { FriendRequestForm } from './friend-request-form';

export type FriendPresence = 'online' | 'away' | 'offline';
/** O que a própria pessoa escolhe; `offline` é só estar desconectada. */
export type OwnPresence = 'online' | 'away';

export interface FriendRowData {
  /** Id da amizade (usado nas ações). */
  id: string;
  /** Id do usuário: semente do avatar. */
  userId: string;
  name: string;
}

export interface FriendWithPresence extends FriendRowData {
  presence: FriendPresence;
}

/** Ação de uma linha: `null` = deu certo; texto = mensagem de erro. */
type RowAction = (id: string) => Promise<string | null>;

export interface FriendsPanelProps {
  /** `false` enquanto a primeira carga não terminou. */
  loaded: boolean;
  /** Falha ao carregar a lista. */
  error?: string | null | undefined;
  /** Conexão em tempo real aberta (sem ela a presença pode estar velha). */
  connected: boolean;
  ownPresence: OwnPresence;
  onOwnPresenceChange: (status: OwnPresence) => void;
  friends: FriendWithPresence[];
  incoming: FriendRowData[];
  outgoing: FriendRowData[];
  blocked: FriendRowData[];
  onRequest: (email: string) => Promise<string | null>;
  onAccept: RowAction;
  onReject: RowAction;
  /** Bloquear (de um pedido recebido ou de um amigo). */
  onBlock: RowAction;
  /** Desfazer a amizade, cancelar um pedido enviado ou desbloquear. */
  onRemove: RowAction;
}

const PRESENCE_LABEL: Record<FriendPresence, string> = {
  online: 'online',
  away: 'ausente',
  offline: 'offline',
};

const OWN_OPTIONS = [
  { value: 'online', label: 'online' },
  { value: 'away', label: 'ausente' },
] as const;

/** Estado da pessoa: sempre com rótulo em texto; só `online` usa a cor `ok`. */
function PresenceLabel({ presence }: { presence: FriendPresence }) {
  return (
    <span className={presence === 'online' ? 'text-xs text-ok' : 'text-xs text-muted'}>
      {`[${PRESENCE_LABEL[presence]}]`}
    </span>
  );
}

function Row({
  person,
  presence,
  children,
}: {
  person: FriendRowData;
  presence?: FriendPresence;
  children: React.ReactNode;
}) {
  return (
    <li>
      <Card variant="stripe" className="flex items-center gap-3 py-2">
        <AsciiAvatar
          seed={person.userId}
          name={person.name}
          size="sm"
          active={presence === 'online'}
        />
        <span className="flex-1 truncate text-sm text-fg">{person.name}</span>
        {presence ? <PresenceLabel presence={presence} /> : null}
        <span className="flex items-center gap-3">{children}</span>
      </Card>
    </li>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2}>{`${title} (${count})`}</Heading>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">{children}</ul>
    </section>
  );
}

interface Pending {
  person: FriendRowData;
  kind: 'remove' | 'block';
}

/** Texto da confirmação das ações destrutivas. */
function confirmCopy(pending: Pending | null) {
  if (pending?.kind === 'remove') {
    return {
      title: 'desfazer amizade',
      confirmLabel: 'desfazer',
      description: `${pending.person.name} deixa de ser seu amigo e some da sua lista.`,
    };
  }
  return {
    title: 'bloquear',
    confirmLabel: 'bloquear',
    description: pending
      ? `${pending.person.name} não vê mais a sua presença e some da sua lista. a pessoa não é avisada.`
      : undefined,
  };
}

interface SectionProps {
  run: (action: RowAction, id: string) => void;
  ask: (pending: Pending) => void;
}

function IncomingSection({
  rows,
  run,
  ask,
  props,
}: SectionProps & { rows: FriendRowData[]; props: FriendsPanelProps }) {
  return (
    <Section title="pedidos recebidos" count={rows.length}>
      {rows.map((p) => (
        <Row key={p.id} person={p}>
          <Button variant="link" size="sm" onClick={() => run(props.onAccept, p.id)}>
            aceitar
          </Button>
          <Button variant="link" size="sm" onClick={() => run(props.onReject, p.id)}>
            recusar
          </Button>
          <Button
            variant="link"
            tone="danger"
            size="sm"
            onClick={() => ask({ person: p, kind: 'block' })}
          >
            bloquear
          </Button>
        </Row>
      ))}
    </Section>
  );
}

function FriendsSection({ rows, ask }: Pick<SectionProps, 'ask'> & { rows: FriendWithPresence[] }) {
  return (
    <Section title="amigos" count={rows.length}>
      {rows.map((p) => (
        <Row key={p.id} person={p} presence={p.presence}>
          <Button variant="link" size="sm" onClick={() => ask({ person: p, kind: 'remove' })}>
            desfazer
          </Button>
          <Button
            variant="link"
            tone="danger"
            size="sm"
            onClick={() => ask({ person: p, kind: 'block' })}
          >
            bloquear
          </Button>
        </Row>
      ))}
    </Section>
  );
}

/** Pedidos enviados (`cancelar`) e bloqueados (`desbloquear`): as duas apagam a linha. */
function RemovableSection({
  title,
  label,
  note,
  rows,
  onRemove,
  run,
}: Pick<SectionProps, 'run'> & {
  title: string;
  label: string;
  note?: string;
  rows: FriendRowData[];
  onRemove: RowAction;
}) {
  return (
    <Section title={title} count={rows.length}>
      {rows.map((p) => (
        <Row key={p.id} person={p}>
          {note ? <span className="text-xs text-muted">{note}</span> : null}
          <Button variant="link" size="sm" onClick={() => run(onRemove, p.id)}>
            {label}
          </Button>
        </Row>
      ))}
    </Section>
  );
}

/**
 * Painel de amigos: pedir por e-mail, pedidos recebidos e enviados, amigos com presença e
 * bloqueados. Visual: não sabe de rede nem de store (props e callbacks). Ações destrutivas
 * (desfazer, bloquear) pedem confirmação.
 */
export function FriendsPanel(props: FriendsPanelProps) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const run = (action: RowAction, id: string) => {
    setActionError(null);
    void action(id).then(setActionError);
  };

  const confirm = () => {
    if (pending) {
      run(pending.kind === 'remove' ? props.onRemove : props.onBlock, pending.person.id);
    }
    setPending(null);
  };

  const empty =
    props.loaded && props.friends.length + props.incoming.length + props.outgoing.length === 0;
  const copy = confirmCopy(pending);

  return (
    <section aria-label="amigos" className="flex w-full max-w-2xl flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Heading level={1} prefix={null}>
            amigos
          </Heading>
          <TerminalLine tone={props.connected ? 'ok' : 'muted'}>
            {props.connected ? 'conectado' : 'sem conexão em tempo real. tentando de novo...'}
          </TerminalLine>
        </div>
        <ChipGroup
          label="o seu status"
          options={OWN_OPTIONS}
          value={props.ownPresence}
          onChange={props.onOwnPresenceChange}
        />
      </header>

      <FriendRequestForm onRequest={props.onRequest} />

      {[props.error, actionError].map((message) =>
        message ? (
          <TerminalLine key={message} tone="danger" role="alert">
            {message}
          </TerminalLine>
        ) : null,
      )}
      {!props.loaded && !props.error ? <Loading /> : null}
      {empty ? <TerminalLine>ninguém por aqui ainda. peça por e-mail acima.</TerminalLine> : null}

      {props.incoming.length > 0 ? (
        <IncomingSection rows={props.incoming} run={run} ask={setPending} props={props} />
      ) : null}
      {props.friends.length > 0 ? <FriendsSection rows={props.friends} ask={setPending} /> : null}
      {props.outgoing.length > 0 ? (
        <RemovableSection
          title="pedidos enviados"
          label="cancelar"
          note="aguardando"
          rows={props.outgoing}
          onRemove={props.onRemove}
          run={run}
        />
      ) : null}
      {props.blocked.length > 0 ? (
        <RemovableSection
          title="bloqueados"
          label="desbloquear"
          rows={props.blocked}
          onRemove={props.onRemove}
          run={run}
        />
      ) : null}

      <ConfirmDialog
        open={pending !== null}
        title={copy.title}
        description={copy.description}
        confirmLabel={copy.confirmLabel}
        onCancel={() => setPending(null)}
        onConfirm={confirm}
      />
    </section>
  );
}
