import type { Meta, StoryObj } from '@storybook/react-vite';
import { View } from 'react-native';
import { fn } from 'storybook/test';
import { AccountCard } from '../account/account-card';
import { ChangePassphraseForm } from '../account/change-passphrase-form';
import { SessionsList } from '../account/sessions-list';
import { AuthLayout } from '../auth/auth-layout';
import { LoginPanel } from '../auth/login-panel';
import { PassphraseSetupForm } from '../auth/passphrase-setup-form';
import { RegisterPanel } from '../auth/register-panel';
import { UnlockForm } from '../auth/unlock-form';
import { Backdrop } from '../backdrop/backdrop';
import { SCREEN_GUTTER, spacing } from '../foundations/theme';
import { FriendsPanel } from '../friends/friends-panel';
import { PresenceChip } from '../friends/presence-chip';
import { Heading } from '../heading/heading';
import { Intro } from '../intro/intro';
import { TerminalLine } from '../terminal-line/terminal-line';
import { MenuList } from './menu-list';
import { ScreenHeader } from './screen-header';
import { TabBar } from './tab-bar';

const meta = {
  title: 'Telas',
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

// Substitutos das regras do @myrooms/crypto-core (o design system não conhece o domínio).
const validate = (passphrase: string, confirmation: string) => {
  if (passphrase.length < 12) {
    return 'a frase-senha precisa de pelo menos 12 caracteres';
  }
  if (passphrase !== confirmation) {
    return 'as frases-senha não conferem';
  }
  return null;
};
const SAMPLES = [
  'cadeira-nuvem-tropa-ferro-lince-poeira',
  'abacate-zumbido-acervo-lince-tropa-aclive',
];
let sample = 0;
const generate = () => SAMPLES[sample++ % SAMPLES.length] ?? '';
const setupProps = {
  onSubmit: fn(),
  validate,
  generate,
  copy: fn(() => Promise.resolve()),
  minLength: 12,
};
const STATUS = 'mobile scaffold // screen share 1080p60';

export const IntroScreen: Story = {
  name: 'Intro',
  render: () => <Intro onDone={fn()} />,
};

export const IntroConnecting: Story = {
  name: 'Intro (aguardando a sessão)',
  render: () => <Intro onDone={fn()} ready={false} />,
};

export const Login: Story = {
  render: () => (
    <AuthLayout>
      <LoginPanel onProvider={fn()} onCreateAccount={fn()} />
    </AuthLayout>
  ),
};

export const LoginPending: Story = {
  render: () => (
    <AuthLayout>
      <LoginPanel onProvider={fn()} onCreateAccount={fn()} pending="google" />
    </AuthLayout>
  ),
};

export const LoginNotInvited: Story = {
  render: () => (
    <AuthLayout>
      <LoginPanel
        onProvider={fn()}
        onCreateAccount={fn()}
        error="este e-mail não foi convidado. peça acesso a um admin."
      />
    </AuthLayout>
  ),
};

export const Register: Story = {
  render: () => (
    <AuthLayout>
      <RegisterPanel onProvider={fn()} onBack={fn()} />
    </AuthLayout>
  ),
};

export const PassphraseSetup: Story = {
  render: () => (
    <AuthLayout>
      <PassphraseSetupForm {...setupProps} />
    </AuthLayout>
  ),
};

export const PassphraseSetupGenerating: Story = {
  render: () => (
    <AuthLayout>
      <PassphraseSetupForm {...setupProps} pending />
    </AuthLayout>
  ),
};

export const PassphraseSetupFailed: Story = {
  render: () => (
    <AuthLayout>
      <PassphraseSetupForm
        {...setupProps}
        error="não foi possível salvar suas chaves. tente de novo."
      />
    </AuthLayout>
  ),
};

export const Unlock: Story = {
  render: () => (
    <AuthLayout>
      <UnlockForm onSubmit={fn()} onSignOut={fn()} />
    </AuthLayout>
  ),
};

export const UnlockWrongPassphrase: Story = {
  render: () => (
    <AuthLayout>
      <UnlockForm onSubmit={fn()} onSignOut={fn()} error="frase-senha incorreta." />
    </AuthLayout>
  ),
};

/** Home do mobile (scaffold da Fase 0): título, linha de status e o cartão da conta. */
export const Home: Story = {
  render: () => (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing[8],
        paddingHorizontal: SCREEN_GUTTER,
      }}
    >
      <Backdrop variant="dots" />
      <View style={{ alignItems: 'center', gap: spacing[2] }}>
        <Heading level={1} prefix={null}>
          myrooms
        </Heading>
        <TerminalLine>{STATUS}</TerminalLine>
      </View>
      <AccountCard name="Ana Souza" email="ana@exemplo.com" onSignOut={fn()} />
    </View>
  ),
};

const noop = fn((): Promise<string | null> => Promise.resolve(null));
const friendsArgs = {
  loaded: true,
  friends: [
    { id: 'f1', name: 'Bia', presence: 'online' as const },
    { id: 'f2', name: 'Caio', presence: 'away' as const },
    { id: 'f3', name: 'Dani', presence: 'offline' as const },
  ],
  incoming: [{ id: 'i1', name: 'Edu' }],
  outgoing: [{ id: 'o1', name: 'Fabi' }],
  blocked: [],
  onRequest: noop,
  onAccept: noop,
  onReject: noop,
  onBlock: noop,
  onRemove: noop,
};

/** Amigos em cada estado de presença; `desfazer` e `bloquear` pedem `tem certeza?` na própria linha. */
export const Amigos: Story = {
  render: () => (
    <View style={{ flex: 1, paddingHorizontal: SCREEN_GUTTER, paddingVertical: spacing[8] }}>
      <FriendsPanel {...friendsArgs} />
    </View>
  ),
};

const sessionsArgs = {
  loaded: true,
  sessions: [
    {
      id: 's1',
      current: true,
      device: 'Safari · iPhone',
      ip: '203.0.113.7',
      lastSeen: 'agora',
    },
    {
      id: 's2',
      current: false,
      device: 'myrooms desktop · macOS',
      ip: 'este computador',
      lastSeen: 'há 3 h',
    },
    { id: 's3', current: false, device: 'Chrome · Android', ip: 'desconhecido', lastSeen: 'ontem' },
  ],
  onRevoke: fn((): Promise<string | null> => Promise.resolve(null)),
  onRevokeOthers: fn(() => Promise.resolve({ revoked: 2, error: null })),
};

const screen = { flex: 1, paddingHorizontal: SCREEN_GUTTER, paddingVertical: spacing[8] } as const;

/** Sessões ativas; `encerrar` pede `tem certeza?` na própria linha. */
export const Sessoes: Story = {
  render: () => (
    <View style={{ ...screen, gap: spacing[6] }}>
      <ScreenHeader title="sessões" onBack={fn()} />
      <SessionsList {...sessionsArgs} />
    </View>
  ),
};

export const SessoesCarregando: Story = {
  render: () => (
    <View style={{ ...screen, gap: spacing[6] }}>
      <ScreenHeader title="sessões" onBack={fn()} />
      <SessionsList {...sessionsArgs} loaded={false} sessions={[]} />
    </View>
  ),
};

export const SessoesSoEsta: Story = {
  render: () => (
    <View style={{ ...screen, gap: spacing[6] }}>
      <ScreenHeader title="sessões" onBack={fn()} />
      <SessionsList {...sessionsArgs} sessions={sessionsArgs.sessions.slice(0, 1)} />
    </View>
  ),
};

/** Conta: menu de seções e a presença com o aviso de conexão. */
export const Conta: Story = {
  render: () => (
    <View style={{ ...screen, gap: spacing[6] }}>
      <ScreenHeader title="conta" />
      <PresenceChip value="away" onChange={fn()} connected={false} />
      <MenuList
        onSelect={fn()}
        items={[
          { id: 'perfil', label: 'perfil' },
          { id: 'sessoes', label: 'sessões', hint: '3 aparelhos' },
          { id: 'chave', label: 'chave' },
          { id: 'preferencias', label: 'preferências' },
          { id: 'sair', label: 'sair', danger: true },
        ]}
      />
    </View>
  ),
};

/** Abas do app: a ativa entre colchetes e o contador de pedidos em amigos. */
export const Abas: Story = {
  render: () => (
    <View style={{ flex: 1, justifyContent: 'flex-end' }}>
      <TabBar
        activeId="amigos"
        onSelect={fn()}
        tabs={[
          { id: 'salas', label: 'salas' },
          { id: 'amigos', label: 'amigos', badge: '2', badgeDescription: '2 pedidos' },
          { id: 'conta', label: 'conta' },
        ]}
      />
    </View>
  ),
};

/** Trocar a frase-senha (Conta > Chave). */
export const TrocarFraseSenha: Story = {
  render: () => (
    <View style={{ ...screen, gap: spacing[6] }}>
      <ScreenHeader title="chave" onBack={fn()} />
      <ChangePassphraseForm
        minLength={12}
        validate={validate}
        onSubmit={(): Promise<string | null> => Promise.resolve(null)}
      />
    </View>
  ),
};
