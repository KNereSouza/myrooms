import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { RoomMembersPanel } from './room-members-panel';

const meta = {
  title: 'Telas/Salas/Membros',
  component: RoomMembersPanel,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div style={{ width: 380 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    members: [
      { id: 'me', name: 'Ana', owner: true },
      { id: 'u1', name: 'Bia', owner: false },
      { id: 'u2', name: 'Caio', owner: false },
    ],
    candidates: [{ id: 'u3', name: 'Dani' }],
    canManage: true,
    onChange: fn((): Promise<string | null> => Promise.resolve(null)),
    onDelete: fn((): Promise<string | null> => Promise.resolve(null)),
  },
} satisfies Meta<typeof RoomMembersPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Quem criou o grupo: `[excluir grupo]` pede confirmação, `[remover]` pede confirmação (`tem certeza?`) e `[adicionar]` troca a chave. */
export const Owner: Story = {};

/** Quem não criou só vê a lista. */
export const MemberView: Story = { args: { canManage: false } };

export const NoCandidates: Story = { args: { candidates: [] } };
