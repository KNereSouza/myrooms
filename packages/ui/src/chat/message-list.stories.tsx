import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { type MessageItem, MessageList } from './message-list';

const base: MessageItem[] = [
  {
    id: 'm1',
    senderName: 'Bia',
    mine: false,
    text: 'oi! chegou o arquivo?',
    time: '09:41',
    status: 'sent',
  },
  {
    id: 'm2',
    senderName: 'Ana',
    mine: true,
    text: 'chegou sim, valeu',
    time: '09:42',
    status: 'sent',
  },
  {
    id: 'm3',
    senderName: 'Bia',
    mine: false,
    text: 'perfeito.\nvamos falar mais tarde?',
    time: '09:43',
    status: 'sent',
  },
];

const meta = {
  title: 'Telas/Salas/Lista de mensagens',
  component: MessageList,
  parameters: { layout: 'padded' },
  decorators: [
    (Story) => (
      <div style={{ height: 420, display: 'flex' }}>
        <Story />
      </div>
    ),
  ],
  args: {
    label: 'conversa: Bia',
    messages: base,
    hasMore: false,
    loadingOlder: false,
    onLoadOlder: fn(),
    onRetry: fn(),
    typing: null,
  },
} satisfies Meta<typeof MessageList>;

export default meta;
type Story = StoryObj<typeof meta>;

/** As próprias à direita com `você` e borda `fg`; as dos outros à esquerda. Não depende de cor. */
export const Default: Story = {};

export const Empty: Story = { args: { messages: [] } };

export const Typing: Story = { args: { typing: 'Bia está digitando...' } };

export const Sending: Story = {
  args: {
    messages: [
      ...base,
      {
        id: 'm4',
        senderName: 'Ana',
        mine: true,
        text: 'chego em 5',
        time: '09:44',
        status: 'sending',
      },
    ],
  },
};

/** Falhou: o motivo em texto e `[tentar de novo]`. */
export const Failed: Story = {
  args: {
    messages: [
      ...base,
      {
        id: 'm4',
        senderName: 'Ana',
        mine: true,
        text: 'chego em 5',
        time: '09:44',
        status: 'failed',
        error: 'sem conexão.',
      },
    ],
  },
};

/** Versão de chave que este aparelho não tem: o texto vira o aviso, sem quebrar a lista. */
export const Unreadable: Story = {
  args: {
    messages: [
      {
        id: 'u1',
        senderName: 'Bia',
        mine: false,
        text: '[mensagem ilegível]',
        time: '08:00',
        status: 'sent',
        unreadable: true,
      },
      ...base,
    ],
  },
};

export const MoreHistory: Story = { args: { hasMore: true } };

export const LoadingOlder: Story = { args: { hasMore: true, loadingOlder: true } };

/** Muitas mensagens: a região rola e fica focável pelo teclado. */
export const Long: Story = {
  args: {
    messages: Array.from({ length: 40 }, (_, i) => ({
      id: `l${i}`,
      senderName: i % 3 === 0 ? 'Ana' : 'Bia',
      mine: i % 3 === 0,
      text: `mensagem número ${i + 1}`,
      time: '10:00',
      status: 'sent' as const,
    })),
  },
};

const card = { name: 'planta-da-casa.pdf', sizeLabel: '2,3 MB' };

/** Anexos em todos os estados; a legenda é o texto de sempre (e pode faltar). */
export const WithAttachments: Story = {
  args: {
    onDownload: fn(),
    messages: [
      {
        id: 'a1',
        senderName: 'Bia',
        mine: false,
        text: 'olha a planta',
        time: '10:01',
        status: 'sent',
        attachment: { ...card, transfer: 'idle' },
      },
      {
        id: 'a2',
        senderName: 'Bia',
        mine: false,
        text: '',
        time: '10:02',
        status: 'sent',
        attachment: { ...card, name: 'foto.png', sizeLabel: '480 KB', transfer: 'ready' },
      },
      {
        id: 'a3',
        senderName: 'Ana',
        mine: true,
        text: 'baixando...',
        time: '10:03',
        status: 'sent',
        attachment: { ...card, transfer: 'downloading' },
      },
      {
        id: 'a4',
        senderName: 'Ana',
        mine: true,
        text: 'segue',
        time: '10:04',
        status: 'sending',
        attachment: { ...card, name: 'contrato.pdf', transfer: 'idle' },
      },
      {
        id: 'a5',
        senderName: 'Ana',
        mine: true,
        text: '',
        time: '10:05',
        status: 'failed',
        error: 'muitos envios. espere um instante.',
        attachment: { ...card, name: 'video.mov', sizeLabel: '88 MB', transfer: 'idle' },
      },
      {
        id: 'a6',
        senderName: 'Bia',
        mine: false,
        text: 'esse não abre',
        time: '10:06',
        status: 'sent',
        attachment: { name: '', sizeLabel: '', unreadable: true, transfer: 'idle' },
      },
      {
        id: 'a7',
        senderName: 'Bia',
        mine: false,
        text: '',
        time: '10:07',
        status: 'sent',
        attachment: {
          ...card,
          name: 'corrompido.zip',
          transfer: 'failed',
          error: 'arquivo corrompido.',
        },
      },
    ],
  },
};
