import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
import { Heading } from '../heading/heading';
import { TerminalLine } from '../terminal-line/terminal-line';
import type { PersonOption } from './new-room-form';

export interface RoomMemberRow extends PersonOption {
  owner: boolean;
}

export interface RoomMembersPanelProps {
  members: RoomMemberRow[];
  /** Amigos que ainda não estão na sala. */
  candidates: PersonOption[];
  /** Só quem criou o grupo gerencia os membros. */
  canManage: boolean;
  /** Mínimo de pessoas do grupo: com esse tanto, ninguém pode ser removido. */
  minMembers?: number | undefined;
  /** Troca a lista **completa** de membros. Devolve `null` se deu certo, ou o texto do erro. */
  onChange: (memberIds: string[]) => Promise<string | null>;
  /** Exclui o grupo para todos (só o admin vê o botão). Devolve `null` se deu certo, ou o texto do erro. */
  onDelete?: (() => Promise<string | null>) | undefined;
  /** `[voltar]` para a conversa (quando o painel ocupa a tela). */
  onBack?: (() => void) | undefined;
}

/**
 * Quem está na sala (mobile). Quem criou o grupo adiciona e remove; remover pede confirmação na
 * própria linha (`tem certeza?`). Toda mudança troca a chave da sala.
 */
export function RoomMembersPanel({
  members,
  candidates,
  canManage,
  minMembers = 2,
  onChange,
  onDelete,
  onBack,
}: RoomMembersPanelProps) {
  const palette = usePalette();
  const [confirming, setConfirming] = useState<string | null>(null);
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
    <View style={{ gap: spacing[4] }}>
      {onBack ? (
        <View style={{ flexDirection: 'row' }}>
          <Button
            variant="link"
            label="<"
            accessibilityLabel="voltar"
            hitSlop={16}
            onPress={onBack}
          />
        </View>
      ) : null}
      <Heading level={2}>{`membros (${members.length})`}</Heading>
      <View style={{ gap: spacing[3] }}>
        {members.map((m) => (
          <View
            key={m.id}
            style={{
              borderLeftWidth: 2,
              borderLeftColor: palette.border,
              paddingLeft: spacing[3],
              gap: spacing[2],
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
              <MonoText style={{ flex: 1 }} numberOfLines={1}>
                {m.name}
              </MonoText>
              {m.owner ? (
                <MonoText size="xs" tone="muted">
                  [admin]
                </MonoText>
              ) : null}
            </View>
            {canManage && !m.owner && !atMinimum ? (
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: spacing[4],
                }}
              >
                {confirming === m.id ? (
                  <>
                    <MonoText size="xs" tone="danger">
                      tem certeza? a chave da sala muda.
                    </MonoText>
                    <Button
                      variant="link"
                      tone="danger"
                      label="sim"
                      onPress={() => {
                        setConfirming(null);
                        void apply(ids.filter((id) => id !== m.id));
                      }}
                    />
                    <Button variant="link" label="não" onPress={() => setConfirming(null)} />
                  </>
                ) : (
                  <Button
                    variant="link"
                    label="remover"
                    disabled={busy}
                    onPress={() => setConfirming(m.id)}
                  />
                )}
              </View>
            ) : null}
          </View>
        ))}
      </View>
      {canManage && atMinimum ? (
        <TerminalLine>{`um grupo precisa de pelo menos ${minMembers} pessoas.`}</TerminalLine>
      ) : null}
      {canManage ? (
        <View style={{ gap: spacing[2] }}>
          <Heading level={3}>adicionar</Heading>
          {candidates.length === 0 ? (
            <TerminalLine>todos os seus amigos já estão aqui.</TerminalLine>
          ) : (
            candidates.map((c) => (
              <View
                key={c.id}
                style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}
              >
                <MonoText style={{ flex: 1 }} numberOfLines={1}>
                  {c.name}
                </MonoText>
                <Button
                  variant="link"
                  label="adicionar"
                  disabled={busy}
                  onPress={() => void apply([...ids, c.id])}
                />
              </View>
            ))
          )}
        </View>
      ) : null}
      {canManage && onDelete ? (
        <View
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing[4] }}
        >
          {deleting ? (
            <>
              <MonoText size="xs" tone="danger">
                tem certeza? some para todo mundo.
              </MonoText>
              <Button
                variant="link"
                tone="danger"
                label="sim"
                disabled={busy}
                onPress={() => {
                  setDeleting(false);
                  setBusy(true);
                  void onDelete().then((message) => {
                    setError(message);
                    setBusy(false);
                  });
                }}
              />
              <Button variant="link" label="não" onPress={() => setDeleting(false)} />
            </>
          ) : (
            <Button
              variant="link"
              tone="danger"
              label="excluir grupo"
              disabled={busy}
              onPress={() => setDeleting(true)}
            />
          )}
        </View>
      ) : null}
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
    </View>
  );
}
