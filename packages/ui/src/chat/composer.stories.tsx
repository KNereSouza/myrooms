import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Composer } from './composer';

const meta = {
  title: 'Telas/Salas/Compositor',
  component: Composer,
  parameters: { layout: 'padded' },
  args: {
    onSend: fn((): Promise<string | null> => Promise.resolve(null)),
    onTyping: fn(),
  },
} satisfies Meta<typeof Composer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** `Enter` envia, `Shift+Enter` quebra a linha; o contador `0/4000` fica sempre visível. */
export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };

/** O servidor recusou: o texto fica no campo e o erro aparece abaixo. */
export const SendFailed: Story = {
  args: {
    onSend: fn((): Promise<string | null> => Promise.resolve('você não está mais nessa sala.')),
  },
};

/** Limite pequeno só para a história: passar dele avisa em texto e desliga o `[enviar]`. */
export const OverLimit: Story = {
  args: { limit: 5 },
  play: ({ canvasElement }) => {
    const field = canvasElement.querySelector('textarea');
    if (field) {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(field, 'passou do limite');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
  },
};

/** Com `canAttach`, o `[+]` abre o seletor de arquivos. O `↵` continua quadrado, 1x1. */
export const CanAttach: Story = { args: { canAttach: true } };

function pick(canvasElement: HTMLElement, file: File) {
  const input = canvasElement.querySelector<HTMLInputElement>('input[type=file]');
  if (input) {
    const data = new DataTransfer();
    data.items.add(file);
    input.files = data.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

/** Arquivo escolhido: a etiqueta mostra nome e tamanho com `[x]`, e dá para enviar sem legenda. */
export const FileChosen: Story = {
  args: { canAttach: true },
  play: ({ canvasElement }) => {
    pick(canvasElement, new File([new Uint8Array(2_411_724)], 'planta-da-casa.pdf'));
  },
};

/** O arquivo passa do máximo: o motivo aparece em texto e nada fica escolhido. */
export const FileTooBig: Story = {
  args: { canAttach: true, maxFileBytes: 1024 },
  play: ({ canvasElement }) => {
    pick(canvasElement, new File([new Uint8Array(4096)], 'grande.bin'));
  },
};

/** Nome longo corta no fim na etiqueta. */
export const FileWithLongName: Story = {
  args: { canAttach: true },
  play: ({ canvasElement }) => {
    pick(
      canvasElement,
      new File(
        [new Uint8Array(10)],
        'relatorio-trimestral-de-vendas-regiao-sul-com-todos-os-anexos-e-observacoes-finais-v12-revisado.xlsx',
      ),
    );
  },
};
