import { BACKDROP_VARIANTS, backdropUsage } from '@myrooms/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from '../card/card';
import { Heading } from '../heading/heading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { Backdrop } from './backdrop';

const meta = {
  title: 'Identidade/Backdrop',
  component: Backdrop,
  parameters: { layout: 'fullscreen' },
  args: { variant: 'dots' },
  argTypes: { variant: { control: 'inline-radio', options: BACKDROP_VARIANTS } },
  render: (args) => (
    <div className="relative min-h-screen bg-bg">
      <Backdrop {...args} />
      <main className="relative mx-auto flex max-w-xl flex-col gap-4 px-6 py-16">
        <Heading level={1}>{`backdrop /${args.variant}`}</Heading>
        <TerminalLine>{backdropUsage[args.variant]}</TerminalLine>
        <Card className="bg-bg">
          <TerminalLine tone="fg">conteúdo por cima do fundo, para checar a leitura.</TerminalLine>
        </Card>
      </main>
    </div>
  ),
} satisfies Meta<typeof Backdrop>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Dots: Story = { args: { variant: 'dots' } };
export const Grid: Story = { args: { variant: 'grid' } };
export const Field: Story = { args: { variant: 'field' } };
export const Scan: Story = { args: { variant: 'scan' } };
export const Rain: Story = { args: { variant: 'rain' } };
