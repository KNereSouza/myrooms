import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ChatPanel } from './chat-panel';

const meta = {
  title: 'Telas/Salas/Conversa',
  component: ChatPanel,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div style={{ height: 560, padding: 16 }}>
        <Story />
      </div>
    ),
  ],
  args: {
    title: 'Bia',
    subtitle: '[online]',
    state: 'ready',
    onMembers: undefined,
    list: {
      messages: [
        { id: 'm1', senderName: 'Bia', mine: false, text: 'oi!', time: '09:41', status: 'sent' },
        {
          id: 'm2',
          senderName: 'Ana',
          mine: true,
          text: 'oi, tudo bem?',
          time: '09:42',
          status: 'sent',
        },
      ],
      hasMore: false,
      loadingOlder: false,
      onLoadOlder: fn(),
      onRetry: fn(),
      typing: 'Bia está digitando...',
    },
    composer: { onSend: fn((): Promise<string | null> => Promise.resolve(null)), onTyping: fn() },
  },
} satisfies Meta<typeof ChatPanel>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Grupo: título da sala, quantos membros e o botão para gerenciá-los. */
export const Group: Story = {
  args: { title: 'casa', subtitle: '3 membros', onMembers: fn() },
};

/** No celular a conversa tem `[voltar]`. */
export const WithBack: Story = { args: { onBack: fn() } };

export const Opening: Story = { args: { state: 'loading' } };

/** A chave da sala não abre neste aparelho (envelope adulterado ou de outra pessoa). */
export const Unreadable: Story = { args: { state: 'unreadable' } };

export const LoadFailed: Story = {
  args: { state: 'error', errorText: 'não foi possível agora. tente de novo.', onReload: fn() },
};
