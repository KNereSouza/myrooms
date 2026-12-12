import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { AttachmentCard } from './attachment-card';

const meta = {
  title: 'Telas/Salas/Anexo (cartão)',
  component: AttachmentCard,
  parameters: { layout: 'padded' },
  args: {
    attachment: { name: 'planta-da-casa.pdf', sizeLabel: '2,3 MB', transfer: 'idle' },
    mine: false,
    canDownload: true,
    onDownload: fn(),
  },
} satisfies Meta<typeof AttachmentCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Só o cartão: o arquivo não foi baixado. `[baixar]` tem rótulo com o nome do arquivo. */
export const Idle: Story = {};

/** As próprias ficam com a borda `fg`, como o balão. */
export const Mine: Story = { args: { mine: true } };

export const Downloading: Story = {
  args: {
    attachment: { name: 'planta-da-casa.pdf', sizeLabel: '2,3 MB', transfer: 'downloading' },
  },
};

export const Ready: Story = {
  args: { attachment: { name: 'planta-da-casa.pdf', sizeLabel: '2,3 MB', transfer: 'ready' } },
};

/** O estado é texto (`[falhou]` + motivo), nunca só cor. */
export const Failed: Story = {
  args: {
    attachment: {
      name: 'planta-da-casa.pdf',
      sizeLabel: '2,3 MB',
      transfer: 'failed',
      error: 'arquivo corrompido.',
    },
  },
};

/** Enquanto a mensagem envia, não há o que baixar. */
export const Sending: Story = { args: { canDownload: false, mine: true } };

/** Nome longo corta no fim; o nome inteiro fica no `title`. */
export const LongName: Story = {
  args: {
    attachment: {
      name: 'relatorio-trimestral-de-vendas-regiao-sul-com-todos-os-anexos-e-observacoes-finais-v12-revisado.xlsx',
      sizeLabel: '48,2 MB',
      transfer: 'idle',
    },
  },
  decorators: [
    (Story) => (
      <div style={{ width: 320 }}>
        <Story />
      </div>
    ),
  ],
};

/** O nome é sempre texto: nada vira link nem HTML. */
export const HostileName: Story = {
  args: {
    attachment: {
      name: '<img src=x onerror=alert(1)>../../etc/passwd',
      sizeLabel: '1 KB',
      transfer: 'idle',
    },
  },
};

export const Unreadable: Story = {
  args: { attachment: { name: '', sizeLabel: '', unreadable: true, transfer: 'idle' } },
};
