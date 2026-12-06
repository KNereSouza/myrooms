import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import { Button } from './button';
import { Heading } from './heading';
import { Input } from './input';
import { Loading } from './loading';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { spacing, usePalette } from './theme';

export type FriendPresence = 'online' | 'away' | 'offline';
/** O que a própria pessoa escolhe; `offline` é só estar desconectada. */
export type OwnPresence = 'online' | 'away';

export interface FriendRowData {
  /** Id da amizade (usado nas ações). */
  id: string;
  name: string;
}

export interface FriendWithPresence extends FriendRowData {
  presence: FriendPresence;
}

/** Ação de uma linha: `null` = deu certo; texto = mensagem de erro. */
type RowAction = (id: string) => Promise<string | null>;

export interface FriendsPanelProps {
  loaded: boolean;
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
  onBlock: RowAction;
  /** Desfazer a amizade, cancelar um pedido enviado ou desbloquear. */
  onRemove: RowAction;
}

const PRESENCE_LABEL: Record<FriendPresence, string> = {
  online: 'online',
  away: 'ausente',
  offline: 'offline',
};

/** Estado da pessoa: sempre com rótulo em texto; só `online` usa a cor `ok`. */
function PresenceLabel({ presence }: { presence: FriendPresence }) {
  return (
    <MonoText size="xs" tone={presence === 'online' ? 'ok' : 'muted'}>
      {`[${PRESENCE_LABEL[presence]}]`}
    </MonoText>
  );
}

interface Pending {
  id: string;
  kind: 'remove' | 'block';
}

function Row({
  person,
  presence,
  children,
}: {
  person: FriendRowData;
  presence?: FriendPresence;
  children: ReactNode;
}) {
  const palette = usePalette();
  return (
    <View
      style={{
        borderLeftWidth: 2,
        borderLeftColor: palette.border,
        paddingLeft: spacing[3],
        gap: spacing[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <MonoText style={{ flex: 1 }} numberOfLines={1}>
          {person.name}
        </MonoText>
        {presence ? <PresenceLabel presence={presence} /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] }}>{children}</View>
    </View>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: spacing[3] }}>
      <Heading level={2}>{`${title} (${count})`}</Heading>
      <View style={{ gap: spacing[3] }}>{children}</View>
    </View>
  );
}

/** Pedir amizade por e-mail. Limpa o campo e confirma em `ok` quando o pedido sai. */
function RequestForm({ onRequest }: { onRequest: (email: string) => Promise<string | null> }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const submit = async () => {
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
    <View style={{ gap: spacing[3] }}>
      <Input
        label="adicionar por e-mail"
        placeholder="pessoa@exemplo.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          setError(null);
        }}
        error={error}
      />
      <View style={{ flexDirection: 'row' }}>
        <Button
          label="pedir"
          disabled={busy || email.trim() === ''}
          onPress={() => void submit()}
        />
      </View>
      {sentTo ? <TerminalLine tone="ok">{`pedido enviado para ${sentTo}`}</TerminalLine> : null}
    </View>
  );
}

/**
 * Painel de amigos (mobile): pedir por e-mail, pedidos recebidos e enviados, amigos com presença e
 * bloqueados. Visual: não sabe de rede nem de store. Desfazer e bloquear pedem confirmação na própria
 * linha (`tem certeza?`), sem diálogo.
 */
export function FriendsPanel(props: FriendsPanelProps) {
  const [pending, setPending] = useState<Pending | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const run = (action: RowAction, id: string) => {
    setActionError(null);
    void action(id).then(setActionError);
  };

  /** `desfazer`/`bloquear` abrem a confirmação da linha; ela troca os botões por `sim`/`não`. */
  const destructive = (id: string, kind: Pending['kind'], label: string): ReactNode => {
    if (pending?.id === id && pending.kind === kind) {
      return (
        <>
          <MonoText size="xs" tone="danger">
            tem certeza?
          </MonoText>
          <Button
            variant="link"
            tone="danger"
            label="sim"
            onPress={() => {
              setPending(null);
              run(kind === 'remove' ? props.onRemove : props.onBlock, id);
            }}
          />
          <Button variant="link" label="não" onPress={() => setPending(null)} />
        </>
      );
    }
    return (
      <Button
        variant="link"
        tone={kind === 'block' ? 'danger' : 'default'}
        label={label}
        onPress={() => setPending({ id, kind })}
      />
    );
  };

  const empty =
    props.loaded && props.friends.length + props.incoming.length + props.outgoing.length === 0;

  return (
    <View style={{ alignSelf: 'stretch', gap: spacing[6] }}>
      <View style={{ gap: spacing[2] }}>
        <Heading level={1} prefix={null}>
          amigos
        </Heading>
        <TerminalLine tone={props.connected ? 'ok' : 'muted'}>
          {props.connected ? 'conectado' : 'sem conexão em tempo real. tentando de novo...'}
        </TerminalLine>
        <View style={{ flexDirection: 'row', gap: spacing[4] }}>
          {(['online', 'away'] as const).map((status) => (
            <Button
              key={status}
              variant={props.ownPresence === status ? 'bordered' : 'link'}
              label={status === 'away' ? 'ausente' : status}
              brackets={false}
              accessibilityState={{ selected: props.ownPresence === status }}
              onPress={() => props.onOwnPresenceChange(status)}
            />
          ))}
        </View>
      </View>

      <RequestForm onRequest={props.onRequest} />

      {[props.error, actionError].map((message) =>
        message ? (
          <TerminalLine key={message} tone="danger" accessibilityRole="alert">
            {message}
          </TerminalLine>
        ) : null,
      )}
      {!props.loaded && !props.error ? <Loading /> : null}
      {empty ? <TerminalLine>ninguém por aqui ainda. peça por e-mail acima.</TerminalLine> : null}

      {props.incoming.length > 0 ? (
        <Section title="pedidos recebidos" count={props.incoming.length}>
          {props.incoming.map((p) => (
            <Row key={p.id} person={p}>
              <Button variant="link" label="aceitar" onPress={() => run(props.onAccept, p.id)} />
              <Button variant="link" label="recusar" onPress={() => run(props.onReject, p.id)} />
              {destructive(p.id, 'block', 'bloquear')}
            </Row>
          ))}
        </Section>
      ) : null}

      {props.friends.length > 0 ? (
        <Section title="amigos" count={props.friends.length}>
          {props.friends.map((p) => (
            <Row key={p.id} person={p} presence={p.presence}>
              {destructive(p.id, 'remove', 'desfazer')}
              {destructive(p.id, 'block', 'bloquear')}
            </Row>
          ))}
        </Section>
      ) : null}

      {props.outgoing.length > 0 ? (
        <Section title="pedidos enviados" count={props.outgoing.length}>
          {props.outgoing.map((p) => (
            <Row key={p.id} person={p}>
              <MonoText size="xs" tone="muted">
                aguardando
              </MonoText>
              <Button variant="link" label="cancelar" onPress={() => run(props.onRemove, p.id)} />
            </Row>
          ))}
        </Section>
      ) : null}

      {props.blocked.length > 0 ? (
        <Section title="bloqueados" count={props.blocked.length}>
          {props.blocked.map((p) => (
            <Row key={p.id} person={p}>
              <Button
                variant="link"
                label="desbloquear"
                onPress={() => run(props.onRemove, p.id)}
              />
            </Row>
          ))}
        </Section>
      ) : null}
    </View>
  );
}
