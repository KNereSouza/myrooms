import type { Meta, StoryObj } from '@storybook/react-vite';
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

export const Disabled: Story = { args: { disabled: true } };

export const MessageComposer: Story = {
  render: () => <TextArea label="mensagem" placeholder="escreva uma mensagem..." />,
};
