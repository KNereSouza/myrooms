import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { RoomList } from './room-list';

const meta = {
  title: 'Telas/Salas/Lista de salas',
  component: RoomList,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div style={{ width: 280 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    loaded: true,
    activeId: 'r1',
    onSelect: fn(),
    onNew: fn(),
    rooms: [
      { id: 'r1', title: 'Bia', avatarSeed: 'user-bia', kind: 'dm', presence: 'online', unread: 3 },
      { id: 'r2', title: 'casa', avatarSeed: 'room-casa', kind: 'group', unread: 0 },
      { id: 'r3', title: 'Caio', avatarSeed: 'user-caio', kind: 'dm', presence: 'away', unread: 0 },
      {
        id: 'r4',
        title: 'Dani',
        avatarSeed: 'user-dani',
        kind: 'dm',
        presence: 'offline',
        unread: 120,
      },
    ],
  },
} satisfies Meta<typeof RoomList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Aba das mensagens diretas: presença em texto, não lidas `[3]` e `[99+]` e a sala aberta com borda `fg`. */
export const Default: Story = {};

/** A sala aberta é um grupo: a aba "salas em grupo" abre sozinha e mostra `nova sala`. */
export const GrupoAberto: Story = { args: { activeId: 'r2' } };

export const Empty: Story = { args: { rooms: [], activeId: null } };

export const Loading: Story = { args: { loaded: false, rooms: [] } };

export const LoadFailed: Story = {
  args: { loaded: false, rooms: [], error: 'não foi possível agora. tente de novo.' },
};
