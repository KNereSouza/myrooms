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
    activeId: 'r2',
    onSelect: fn(),
    onNew: fn(),
    rooms: [
      { id: 'r1', title: 'Bia', avatarSeed: 'user-bia', presence: 'online', unread: 3 },
      { id: 'r2', title: 'casa', avatarSeed: 'room-casa', unread: 0 },
      { id: 'r3', title: 'Caio', avatarSeed: 'user-caio', presence: 'away', unread: 0 },
      { id: 'r4', title: 'Dani', avatarSeed: 'user-dani', presence: 'offline', unread: 120 },
    ],
  },
} satisfies Meta<typeof RoomList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** DMs com a presença em texto, um grupo, não lidas `[3]` e `[99+]`, e a sala aberta com borda `fg`. */
export const Default: Story = {};

export const Empty: Story = { args: { rooms: [], activeId: null } };

export const Loading: Story = { args: { loaded: false, rooms: [] } };

export const LoadFailed: Story = {
  args: { loaded: false, rooms: [], error: 'não foi possível agora. tente de novo.' },
};
