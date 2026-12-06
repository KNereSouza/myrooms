import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { FriendsPanel } from './friends-panel';

const ok = fn((): Promise<string | null> => Promise.resolve(null));

const meta = {
  title: 'Telas/Amigos/Painel',
  component: FriendsPanel,
  parameters: { layout: 'padded' },
  args: {
    loaded: true,
    connected: true,
    ownPresence: 'online',
    onOwnPresenceChange: fn(),
    friends: [
      { id: 'f1', userId: 'user-bia', name: 'Bia', presence: 'online' },
      { id: 'f2', userId: 'user-caio', name: 'Caio', presence: 'away' },
      { id: 'f3', userId: 'user-dani', name: 'Dani', presence: 'offline' },
    ],
    incoming: [{ id: 'i1', userId: 'user-edu', name: 'Edu' }],
    outgoing: [{ id: 'o1', userId: 'user-fabi', name: 'Fabi' }],
    blocked: [],
    onRequest: ok,
    onAccept: ok,
    onReject: ok,
    onBlock: ok,
    onRemove: ok,
  },
} satisfies Meta<typeof FriendsPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Amigos em cada estado de presença, um pedido recebido e um enviado. */
export const Default: Story = {};

export const Loading: Story = { args: { loaded: false, friends: [], incoming: [], outgoing: [] } };

export const Empty: Story = { args: { friends: [], incoming: [], outgoing: [] } };

export const LoadFailed: Story = {
  args: {
    loaded: false,
    error: 'não foi possível agora. tente de novo.',
    friends: [],
    incoming: [],
    outgoing: [],
  },
};

/** Sem o WebSocket a presença pode estar velha: o painel avisa. */
export const Reconnecting: Story = { args: { connected: false } };

export const Away: Story = { args: { ownPresence: 'away' } };

export const WithBlocked: Story = {
  args: { blocked: [{ id: 'b1', userId: 'user-gabi', name: 'Gabi' }] },
};

/** O servidor recusa o pedido (já são amigos). */
export const RequestRejected: Story = {
  args: {
    onRequest: fn((): Promise<string | null> => Promise.resolve('vocês já são amigos.')),
  },
};

/** Clique em `aceitar`: a falha aparece sob o formulário. */
export const ActionFails: Story = {
  args: {
    onAccept: fn((): Promise<string | null> => Promise.resolve('esse pedido já foi respondido.')),
  },
};
