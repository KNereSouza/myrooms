import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { NewRoomForm } from './new-room-form';

const meta = {
  title: 'Telas/Salas/Nova sala',
  component: NewRoomForm,
  parameters: { layout: 'centered' },
  decorators: [
    (Story) => (
      <div style={{ width: 360 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    friends: [
      { id: 'u1', name: 'Bia' },
      { id: 'u2', name: 'Caio' },
      { id: 'u3', name: 'Dani' },
    ],
    onCreate: fn((): Promise<string | null> => Promise.resolve(null)),
    onCancel: fn(),
  },
} satisfies Meta<typeof NewRoomForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const NoFriends: Story = { args: { friends: [] } };

export const CreateFailed: Story = {
  args: {
    onCreate: fn(
      (): Promise<string | null> => Promise.resolve('alguém ainda não criou a frase-senha.'),
    ),
  },
};
