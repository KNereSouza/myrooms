import type { Meta, StoryObj } from '@storybook/react-vite';
import { Backdrop } from '../backdrop/backdrop';
import { Input } from './input';
import { TextArea } from './text-area';

const meta = {
  title: 'Formulários/Input',
  component: Input,
  args: { label: 'e-mail', placeholder: 'voce@exemplo.com', type: 'email' },
  decorators: [(Story) => <div className="max-w-sm">{Story()}</div>],
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const WithHint: Story = {
  args: {
    label: 'frase-senha',
    type: 'password',
    placeholder: '',
    hint: '12+ caracteres, ou gere uma.',
  },
};

export const WithError: Story = {
  args: { defaultValue: 'alguem@fora.com', error: 'e-mail fora da allowlist' },
};

/** Senha com `[ver]`/`[ocultar]` dentro do campo. */
export const Revealable: Story = {
  args: {
    label: 'frase-senha',
    type: 'password',
    revealable: true,
    defaultValue: 'bolha-babosa-pomba-sobra-deslize-habitar',
    placeholder: '',
  },
};

/** O fundo do campo é `bg` translúcido com blur: o padrão atrás aparece suavizado. */
export const OverBackdrop: Story = {
  render: () => (
    <div className="relative flex min-h-64 items-center justify-center overflow-hidden p-8">
      <Backdrop variant="grid" />
      <div className="relative w-full max-w-sm">
        <Input label="e-mail" placeholder="voce@exemplo.com" />
      </div>
    </div>
  ),
};

export const Disabled: Story = { args: { disabled: true } };

export const MessageComposer: Story = {
  render: () => <TextArea label="mensagem" placeholder="escreva uma mensagem..." />,
};
