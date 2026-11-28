import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './button';

const meta = {
  title: 'Ações/Button',
  component: Button,
  args: { children: 'entrar na sala' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['bordered', 'link'] },
    tone: { control: 'inline-radio', options: ['default', 'danger'] },
    size: { control: 'inline-radio', options: ['sm', 'md'] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Bordered: Story = {};

export const Small: Story = { args: { size: 'sm', children: 'salvar' } };

export const Link: Story = { args: { variant: 'link', children: 'salas' } };

export const Danger: Story = { args: { tone: 'danger', children: 'sair da chamada' } };

export const Disabled: Story = { args: { disabled: true, children: 'enviar' } };

/** Linha de ações típica de um modal: secundária à esquerda, primária à direita. */
export const ActionRow: Story = {
  render: () => (
    <div className="flex justify-end gap-3">
      <Button size="sm">cancelar</Button>
      <Button size="sm" tone="danger">
        excluir
      </Button>
    </div>
  ),
};
