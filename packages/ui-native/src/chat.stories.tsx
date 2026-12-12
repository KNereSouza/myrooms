import type { Meta, StoryObj } from '@storybook/react-vite';
import { View } from 'react-native';
import { fn } from 'storybook/test';
import { ChatPanel } from './chat-panel';
import { NewRoomForm } from './new-room-form';
import { RoomList } from './room-list';
import { RoomMembersPanel } from './room-members-panel';
import { SCREEN_GUTTER } from './theme';

const pad = {
  flex: 1,
  paddingHorizontal: SCREEN_GUTTER,
  paddingTop: 24,
  paddingBottom: 16,
} as const;

const meta = {
  title: 'Salas',
  decorators: [
    (Story) => (
      <View style={pad}>
        <Story />
      </View>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const send = fn((): Promise<string | null> => Promise.resolve(null));

const messages = [
  {
    id: 'm1',
    senderName: 'Bia',
    mine: false,
    text: 'oi! chegou o arquivo?',
    time: '09:41',
    status: 'sent' as const,
  },
  {
    id: 'm2',
    senderName: 'Ana',
    mine: true,
    text: 'chegou sim, valeu',
    time: '09:42',
    status: 'sent' as const,
  },
  {
    id: 'm3',
    senderName: 'Bia',
    mine: false,
    text: 'perfeito. vamos falar mais tarde?',
    time: '09:43',
    status: 'sent' as const,
  },
];
const list = {
  messages,
  hasMore: false,
  loadingOlder: false,
  onLoadOlder: fn(),
  onRetry: fn(),
  typing: null,
};
const chat = {
  title: 'Bia',
  subtitle: '[online]',
  state: 'ready' as const,
  list,
  composer: { onSend: send, onTyping: fn() },
};

/** DMs com presença em texto, um grupo, `[3]` e `[99+]` de não lidas. */
export const Lista: Story = {
  render: () => (
    <RoomList
      loaded
      onSelect={fn()}
      onNew={fn()}
      rooms={[
        { id: 'r1', title: 'Bia', kind: 'dm', presence: 'online', unread: 3 },
        { id: 'r2', title: 'casa', kind: 'group', unread: 0 },
        { id: 'r3', title: 'Caio', kind: 'dm', presence: 'away', unread: 0 },
        { id: 'r4', title: 'Dani', kind: 'dm', presence: 'offline', unread: 120 },
      ]}
    />
  ),
};

export const ListaVazia: Story = {
  render: () => <RoomList loaded rooms={[]} onSelect={fn()} onNew={fn()} />,
};

export const ListaCarregando: Story = {
  render: () => <RoomList loaded={false} rooms={[]} onSelect={fn()} />,
};

export const Conversa: Story = {
  render: () => <ChatPanel {...chat} onBack={fn()} />,
};

export const ConversaDigitando: Story = {
  render: () => (
    <ChatPanel {...chat} onBack={fn()} list={{ ...list, typing: 'Bia está digitando...' }} />
  ),
};

/** Enviando, e depois falhou com o motivo e `[tentar de novo]`. */
export const ConversaComFalha: Story = {
  render: () => (
    <ChatPanel
      {...chat}
      onBack={fn()}
      list={{
        ...list,
        messages: [
          ...messages,
          {
            id: 'm4',
            senderName: 'Ana',
            mine: true,
            text: 'chego em 5',
            time: '09:44',
            status: 'sending',
          },
          {
            id: 'm5',
            senderName: 'Ana',
            mine: true,
            text: 'e levo o bolo',
            time: '09:45',
            status: 'failed',
            error: 'sem conexão.',
          },
        ],
      }}
    />
  ),
};

export const ConversaVazia: Story = {
  render: () => <ChatPanel {...chat} onBack={fn()} list={{ ...list, messages: [] }} />,
};

export const ConversaGrupo: Story = {
  render: () => (
    <ChatPanel {...chat} title="casa" subtitle="3 membros" onBack={fn()} onMembers={fn()} />
  ),
};

export const ConversaAbrindo: Story = {
  render: () => <ChatPanel {...chat} state="loading" onBack={fn()} />,
};

export const ConversaSemChave: Story = {
  render: () => <ChatPanel {...chat} state="unreadable" onBack={fn()} />,
};

export const ConversaComErro: Story = {
  render: () => (
    <ChatPanel
      {...chat}
      state="error"
      errorText="não foi possível agora. tente de novo."
      onReload={fn()}
      onBack={fn()}
    />
  ),
};

export const NovaSala: Story = {
  render: () => (
    <NewRoomForm
      friends={[
        { id: 'u1', name: 'Bia' },
        { id: 'u2', name: 'Caio' },
        { id: 'u3', name: 'Dani' },
      ]}
      onCreate={send}
      onCancel={fn()}
    />
  ),
};

export const MembrosAdmin: Story = {
  render: () => (
    <RoomMembersPanel
      canManage
      members={[
        { id: 'me', name: 'Ana', owner: true },
        { id: 'u1', name: 'Bia', owner: false },
        { id: 'u2', name: 'Caio', owner: false },
      ]}
      candidates={[{ id: 'u3', name: 'Dani' }]}
      onChange={send}
    />
  ),
};

export const MembrosSomenteLeitura: Story = {
  render: () => (
    <RoomMembersPanel
      canManage={false}
      members={[
        { id: 'me', name: 'Ana', owner: true },
        { id: 'u1', name: 'Bia', owner: false },
      ]}
      candidates={[]}
      onChange={send}
    />
  ),
};
