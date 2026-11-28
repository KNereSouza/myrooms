import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card } from './card';

const meta = {
  title: 'Layout/Card',
  component: Card,
  args: {
    children: (
      <div className="space-y-1">
        <p className="font-bold text-fg">sala #geral</p>
        <p className="text-xs text-muted">3 membros · criptografada</p>
      </div>
    ),
  },
  decorators: [(Story) => <div className="max-w-sm">{Story()}</div>],
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Box: Story = {};

export const Active: Story = { args: { active: true } };

export const Stripe: Story = { args: { variant: 'stripe' } };
