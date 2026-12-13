import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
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
  loaded: boolean;
  error?: string | null | undefined;
  sessions: SessionRowData[];
  /** `null` = deu certo; texto = mensagem de erro. */
  onRevoke: (id: string) => Promise<string | null>;
  onRevokeOthers: () => Promise<{ revoked: number; error: string | null }>;
}

type Pending = { kind: 'one'; id: string } | { kind: 'others' };

interface RowActionsProps {
  asking: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}

function RowActions({ asking, busy, onAsk, onCancel, onConfirm }: RowActionsProps) {
  if (!asking) {
    return <Button variant="link" label="encerrar" onPress={onAsk} />;
  }
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
      <MonoText size="xs" tone="danger">
        tem certeza?
      </MonoText>
      <Button variant="link" tone="danger" label="sim" disabled={busy} onPress={onConfirm} />
      <Button variant="link" label="não" disabled={busy} onPress={onCancel} />
    </View>
  );
}

function Row({ session, ...actions }: { session: SessionRowData } & RowActionsProps) {
  const palette = usePalette();
  return (
    <View
      style={{
        borderLeftWidth: 2,
        borderLeftColor: session.current ? palette.fg : palette.border,
        paddingLeft: spacing[3],
        gap: spacing[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <MonoText style={{ flex: 1 }} numberOfLines={1}>
          {session.device}
        </MonoText>
        {session.current ? (
          <MonoText size="xs" tone="ok">
            [este aparelho]
          </MonoText>
        ) : null}
      </View>
      <MonoText size="xs" tone="muted">{`${session.ip} · ativo ${session.lastSeen}`}</MonoText>
      {session.current ? null : (
        <View style={{ flexDirection: 'row' }}>
          <RowActions {...actions} />
        </View>
      )}
    </View>
  );
}

/**
 * Sessões ativas da conta (mobile). Encerrar pede confirmação na própria linha (`tem certeza?`),
 * sem diálogo. A sessão atual é marcada em texto e não tem botão (para sair, use `sair`).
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
    <View style={{ gap: spacing[4] }}>
      {error ? <TerminalLine tone="danger">{error}</TerminalLine> : null}
      {sessions.length === 0 ? (
        <TerminalLine tone="muted">nenhuma sessão ativa.</TerminalLine>
      ) : (
        <View style={{ gap: spacing[4] }}>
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
              onConfirm={() => void confirm()}
            />
          ))}
        </View>
      )}
      {others > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
          {pending?.kind === 'others' ? (
            <>
              <MonoText size="xs" tone="danger">
                tem certeza?
              </MonoText>
              <Button
                variant="link"
                tone="danger"
                label="encerrar todas"
                disabled={busy}
                onPress={() => void confirm()}
              />
              <Button variant="link" label="não" disabled={busy} onPress={() => setPending(null)} />
            </>
          ) : (
            <Button
              variant="link"
              tone="danger"
              label={`encerrar as outras (${others})`}
              onPress={() => {
                setMessage(null);
                setPending({ kind: 'others' });
              }}
            />
          )}
        </View>
      ) : null}
      {message ? (
        <TerminalLine tone={message.ok ? 'ok' : 'danger'}>{message.text}</TerminalLine>
      ) : null}
    </View>
  );
}
