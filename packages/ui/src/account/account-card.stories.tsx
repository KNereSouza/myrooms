import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Backdrop } from '../backdrop/backdrop';
import { Heading } from '../heading/heading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { AccountCard } from './account-card';

const STATUS = 'desktop scaffold // darwin // screen share 1080p60';

const meta = {
  title: 'Telas/Conta',
  component: AccountCard,
  parameters: { layout: 'fullscreen' },
  args: { name: 'Ana Souza', email: 'ana@exemplo.com', onSignOut: fn() },
} satisfies Meta<typeof AccountCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Home do desktop (scaffold da Fase 0): título, linha de status e o cartão da conta. */
export const Home: Story = {
  render: (args) => (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-8 px-6">
      <Backdrop variant="dots" />
      <div className="flex flex-col items-center gap-2">
        <Heading level={1} prefix={null}>
          myrooms
        </Heading>
        <TerminalLine>{STATUS}</TerminalLine>
      </div>
      <AccountCard {...args} />
    </main>
  ),
};

/** Só o cartão, isolado. */
export const Card: Story = {
  parameters: { layout: 'centered' },
};
