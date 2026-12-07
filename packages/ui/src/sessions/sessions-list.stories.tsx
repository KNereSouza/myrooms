import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { SessionsList } from './sessions-list';

const meta = {
  title: 'Telas/Conta/Sessões',
  component: SessionsList,
  parameters: { layout: 'padded' },
  args: {
    loaded: true,
    sessions: [
      {
        id: 's1',
        current: true,
        device: 'myrooms desktop · macOS',
        ip: 'este computador',
        lastSeen: 'agora',
      },
      {
        id: 's2',
        current: false,
        device: 'Safari · iPhone',
        ip: '203.0.113.7',
        lastSeen: 'há 3 h',
      },
      {
        id: 's3',
        current: false,
        device: 'Chrome · Android',
        ip: 'desconhecido',
        lastSeen: 'ontem',
      },
    ],
    onRevoke: fn((): Promise<string | null> => Promise.resolve(null)),
    onRevokeOthers: fn(() => Promise.resolve({ revoked: 2, error: null })),
  },
} satisfies Meta<typeof SessionsList>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Carregando: Story = { args: { loaded: false, sessions: [] } };
export const ErroAoCarregar: Story = {
  args: { loaded: false, sessions: [], error: 'sem conexão com o servidor. tente de novo.' },
};
export const SoEsta: Story = { args: { sessions: [] } };
export const FalhaAoEncerrar: Story = {
  args: { onRevoke: fn(() => Promise.resolve('essa sessão não existe mais.')) },
};
