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
