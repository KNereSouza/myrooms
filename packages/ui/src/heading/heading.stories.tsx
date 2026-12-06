import type { Meta, StoryObj } from '@storybook/react-vite';
import { Heading } from './heading';

const meta = {
  title: 'Tipografia/Heading',
  component: Heading,
  args: { children: 'salas' },
} satisfies Meta<typeof Heading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Level2: Story = {};

export const Level1: Story = { args: { level: 1, children: 'amigos' } };

export const Level3: Story = { args: { level: 3, children: 'membros' } };

/** Todos os níveis usam o mesmo `#` fino e translúcido; só o tamanho da fonte muda. */
export const Levels: Story = {
  render: () => (
    <div className="flex flex-col gap-4">
      <Heading level={1}>título</Heading>
      <Heading level={2}>subtítulo</Heading>
      <Heading level={3}>seção</Heading>
    </div>
  ),
};

export const NoPrefix: Story = { args: { prefix: null, children: 'myrooms' } };
