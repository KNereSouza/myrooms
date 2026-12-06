import { type AutoAway, deviceLabel, ipLabel, relativeTime } from '@myrooms/client-core';
import { PASSPHRASE_MIN_LENGTH, validatePassphrasePair } from '@myrooms/crypto-core';
import {
  AccountCard,
  Button,
  ChangePassphraseForm,
  Heading,
  MenuList,
  ScreenHeader,
  SessionsList,
  TerminalLine,
} from '@myrooms/ui-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useStore } from 'zustand';
import { Screen } from '../../app/screen';
import { authClient } from '../../shared/api/index';
import { useServices } from '../../shared/services/index';
import { useCryptoSession } from '../../shared/store/index';
import { useSignOut } from '../auth/index';

export type AccountSection = 'perfil' | 'sessoes' | 'chave' | 'preferencias';

/** Menu da Conta: cada item abre uma tela empilhada (com `[voltar]`). */
export function AccountMenuScreen({ onOpen }: { onOpen: (section: AccountSection) => void }) {
  const signOut = useSignOut();
  const { sessions } = useServices();
  const count = useStore(sessions, (s) => s.sessions.length);
  return (
    <Screen>
      <ScreenHeader title="conta" />
      <MenuList
        onSelect={(id) => (id === 'sair' ? void signOut() : onOpen(id as AccountSection))}
        items={[
          { id: 'perfil', label: 'perfil' },
          {
            id: 'sessoes',
            label: 'sessões',
            hint: count > 0 ? `${count} ${count === 1 ? 'aparelho' : 'aparelhos'}` : undefined,
          },
          { id: 'chave', label: 'chave' },
          { id: 'preferencias', label: 'preferências' },
          { id: 'sair', label: 'sair', danger: true },
        ]}
      />
    </Screen>
  );
}

export function ProfileScreen({ onBack }: { onBack: () => void }) {
  const { data: session } = authClient.useSession();
  const signOut = useSignOut();
  return (
    <Screen>
      <ScreenHeader title="perfil" onBack={onBack} />
      {session?.user ? (
        <AccountCard
          name={session.user.name}
          email={session.user.email}
          onSignOut={() => void signOut()}
        />
      ) : null}
    </Screen>
  );
}

export function SessionsScreen({ onBack }: { onBack: () => void }) {
  const { sessions: store } = useServices();
  const state = useStore(store);
  useEffect(() => {
    void store.getState().load();
  }, [store]);
  const now = new Date();
  return (
    <Screen>
      <ScreenHeader title="sessões" onBack={onBack} />
      <SessionsList
        loaded={state.loaded}
        error={state.error}
        sessions={state.sessions.map((s) => ({
          id: s.id,
          current: s.current,
          device: deviceLabel(s.userAgent),
          ip: ipLabel(s.ipAddress),
          lastSeen: relativeTime(s.lastSeenAt, now),
        }))}
        onRevoke={state.revoke}
        onRevokeOthers={state.revokeOthers}
      />
    </Screen>
  );
}

export function KeyScreen({ onBack }: { onBack: () => void }) {
  const { changePassphrase } = useServices();
  const lock = useCryptoSession((s) => s.setPrivateKey);
  return (
    <Screen>
      <ScreenHeader title="chave" onBack={onBack} />
      <View style={{ gap: 12 }}>
        <Heading level={2}>bloquear agora</Heading>
        <TerminalLine>
          tira a chave deste aparelho da memória. a frase-senha volta a ser pedida.
        </TerminalLine>
        <View style={{ flexDirection: 'row' }}>
          <Button label="bloquear" onPress={() => lock(null)} />
        </View>
      </View>
      <View style={{ gap: 12 }}>
        <Heading level={2}>trocar a frase-senha</Heading>
        <ChangePassphraseForm
          validate={validatePassphrasePair}
          minLength={PASSPHRASE_MIN_LENGTH}
          onSubmit={changePassphrase}
        />
      </View>
    </Screen>
  );
}

const THEMES = [
  ['sistema', 'sistema'],
  ['claro', 'claro'],
  ['escuro', 'escuro'],
] as const;
const AWAY: readonly AutoAway[] = ['desligado', 5, 10, 30];

/** Opções em linha: a escolhida entre colchetes (mesma gramática do seletor de presença). */
function Choices<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<readonly [T, string]>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
      {options.map(([option, label]) => (
        <Button
          key={String(option)}
          variant="link"
          label={label}
          brackets={option === value}
          accessibilityState={{ selected: option === value }}
          onPress={() => onChange(option)}
        />
      ))}
    </View>
  );
}

export function PreferencesScreen({ onBack }: { onBack: () => void }) {
  const { preferences: store } = useServices();
  const prefs = useStore(store, (s) => s.preferences);
  const update = store.getState().update;
  return (
    <Screen>
      <ScreenHeader title="preferências" onBack={onBack} />
      <View style={{ gap: 12 }}>
        <Heading level={2}>tema</Heading>
        <Choices
          options={THEMES}
          value={prefs.theme}
          onChange={(theme) => void update({ theme })}
        />
      </View>
      <View style={{ gap: 12 }}>
        <Heading level={2}>animações</Heading>
        <Choices
          options={[
            ['sistema', 'seguir o sistema'],
            ['sempre', 'reduzir sempre'],
          ]}
          value={prefs.motion}
          onChange={(motion) => void update({ motion })}
        />
      </View>
      <View style={{ gap: 12 }}>
        <Heading level={2}>ausente automático</Heading>
        <Choices
          options={AWAY.map((v) => [v, v === 'desligado' ? v : `${v} min`] as const)}
          value={prefs.autoAwayMinutes}
          onChange={(autoAwayMinutes) => void update({ autoAwayMinutes })}
        />
        <TerminalLine tone="muted">
          sem tocar no app por esse tempo, seus amigos veem você como ausente.
        </TerminalLine>
      </View>
      <View style={{ gap: 12 }}>
        <Heading level={2}>notificações</Heading>
        <TerminalLine tone="muted">chegam junto com as salas, na próxima fase.</TerminalLine>
      </View>
    </Screen>
  );
}
