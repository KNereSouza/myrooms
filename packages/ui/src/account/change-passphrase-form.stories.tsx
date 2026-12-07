import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChangePassphraseForm } from './change-passphrase-form';

const meta = {
  title: 'Telas/Conta/Trocar frase-senha',
  component: ChangePassphraseForm,
  parameters: { layout: 'padded' },
  args: {
    minLength: 12,
    validate: (a, b) => {
      if (a.length < 12) {
        return 'frase muito curta';
      }
      return a === b ? null : 'as frases não conferem';
    },
    onSubmit: (): Promise<string | null> => Promise.resolve(null),
  },
} satisfies Meta<typeof ChangePassphraseForm>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const FraseAtualErrada: Story = {
  args: { onSubmit: () => Promise.resolve('frase-senha atual incorreta') },
};
