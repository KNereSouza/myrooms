import { useState } from 'react';
import { Button } from '../button/button';
import { Card } from '../card/card';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface SessionRowData {
  id: string;
  /** Esta é a sessão do aparelho que está olhando a lista. */
  current: boolean;
  /** Já formatado (`Safari · iPhone`). */
  device: string;
  /** Já formatado (`203.0.113.7`, `este computador`). */
  ip: string;
  /** Já formatado (`há 5 min`). */
  lastSeen: string;
}

export interface SessionsListProps {
  /** `false` enquanto a primeira carga não terminou. */
  loaded: boolean;
  error?: string | null | undefined;
  sessions: SessionRowData[];
  /** `null` = deu certo; texto = mensagem de erro. */
  onRevoke: (id: string) => Promise<string | null>;
  onRevokeOthers: () => Promise<{ revoked: number; error: string | null }>;
}

type Pending = { kind: 'one'; id: string } | { kind: 'others' };

function RowActions({
  asking,
  busy,
  onAsk,
  onCancel,
  onConfirm,
}: {
  asking: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!asking) {
    return (
      <Button variant="link" size="sm" onClick={onAsk}>
        encerrar
      </Button>
    );
  }
  return (
    <span className="flex items-center gap-3">
      <span className="text-fg">tem certeza?</span>
      <Button variant="link" tone="danger" size="sm" disabled={busy} onClick={onConfirm}>
        encerrar
      </Button>
      <Button variant="link" size="sm" disabled={busy} onClick={onCancel}>
        cancelar
      </Button>
    </span>
  );
}

function Row({
  session,
  asking,
  busy,
  onAsk,
  onCancel,
  onConfirm,
}: {
  session: SessionRowData;
  asking: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <li>
      <Card variant="stripe" active={session.current} className="flex flex-col gap-1 py-2">
        <div className="flex items-center gap-3">
          <span className="flex-1 truncate text-sm text-fg">{session.device}</span>
          {session.current ? <span className="text-xs text-ok">[este aparelho]</span> : null}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted">
          <span className="flex-1 truncate">{`${session.ip} · ativo ${session.lastSeen}`}</span>
          {session.current ? null : (
            <RowActions
              asking={asking}
              busy={busy}
              onAsk={onAsk}
              onCancel={onCancel}
              onConfirm={onConfirm}
            />
          )}
        </div>
      </Card>
    </li>
  );
}

/**
 * Sessões ativas da conta. Encerrar pede confirmação na própria linha (`tem certeza?`), sem
 * diálogo. A sessão atual é marcada com texto e não tem botão (para sair, use `sair`).
 */
export function SessionsList({
  loaded,
  error,
  sessions,
  onRevoke,
  onRevokeOthers,
}: SessionsListProps) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);

  if (!loaded) {
    return error ? <TerminalLine tone="danger">{error}</TerminalLine> : <Loading />;
  }

  const others = sessions.filter((s) => !s.current).length;

  const confirm = async () => {
    if (!pending) {
      return;
    }
    setBusy(true);
    if (pending.kind === 'one') {
      const failure = await onRevoke(pending.id);
      setMessage(failure ? { text: failure, ok: false } : { text: 'sessão encerrada.', ok: true });
    } else {
      const result = await onRevokeOthers();
      setMessage(
        result.error
          ? { text: result.error, ok: false }
          : { text: `${result.revoked} sessões encerradas.`, ok: true },
      );
    }
    setBusy(false);
    setPending(null);
  };

  return (
    <section className="flex flex-col gap-3">
      {error ? <TerminalLine tone="danger">{error}</TerminalLine> : null}
      {sessions.length === 0 ? (
        <TerminalLine tone="muted">nenhuma sessão ativa.</TerminalLine>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {sessions.map((s) => (
            <Row
              key={s.id}
              session={s}
              asking={pending?.kind === 'one' && pending.id === s.id}
              busy={busy}
              onAsk={() => {
                setMessage(null);
                setPending({ kind: 'one', id: s.id });
              }}
              onCancel={() => setPending(null)}
              onConfirm={confirm}
            />
          ))}
        </ul>
      )}
      {others > 0 ? (
        <div className="flex items-center gap-3 text-xs">
          {pending?.kind === 'others' ? (
            <>
              <span className="text-fg">tem certeza?</span>
              <Button variant="link" tone="danger" size="sm" disabled={busy} onClick={confirm}>
                encerrar todas
              </Button>
              <Button variant="link" size="sm" disabled={busy} onClick={() => setPending(null)}>
                cancelar
              </Button>
            </>
          ) : (
            <Button
              variant="link"
              tone="danger"
              size="sm"
              onClick={() => {
                setMessage(null);
                setPending({ kind: 'others' });
              }}
            >
              {`encerrar as outras (${others})`}
            </Button>
          )}
        </div>
      ) : null}
      {message ? (
        <TerminalLine tone={message.ok ? 'ok' : 'danger'}>{message.text}</TerminalLine>
      ) : null}
    </section>
  );
}
