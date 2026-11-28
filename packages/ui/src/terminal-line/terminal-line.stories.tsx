import type { Meta, StoryObj } from '@storybook/react-vite';
import { TerminalLine } from './terminal-line';

const meta = {
  title: 'Feedback/TerminalLine',
  component: TerminalLine,
  args: { children: 'nenhuma sala ainda' },
  argTypes: { tone: { control: 'inline-radio', options: ['muted', 'fg', 'danger', 'ok'] } },
} satisfies Meta<typeof TerminalLine>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Muted: Story = {};

export const Danger: Story = {
  args: { tone: 'danger', role: 'alert', children: 'falha ao decifrar a mensagem' },
};

export const Ok: Story = { args: { tone: 'ok', children: 'e2ee verificado' } };

export const Shell: Story = { args: { prefix: '$', tone: 'fg', children: 'uptime' } };
