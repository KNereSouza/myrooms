import type { Meta, StoryObj } from '@storybook/react-vite';
import { Wordmark } from './wordmark';

const meta = {
  title: 'Identidade/Wordmark',
  component: Wordmark,
  parameters: { layout: 'centered' },
} satisfies Meta<typeof Wordmark>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Entrada: o feixe revela os caracteres e segue em loop. Recarregue a story para rever. */
export const Reveal: Story = { args: { mode: 'reveal', size: 'lg' } };

/** Telas de acesso: feixe passando de tempos em tempos. */
export const Loop: Story = { args: { mode: 'loop', size: 'md' } };

export const Static: Story = { args: { mode: 'static', size: 'md' } };

export const Small: Story = { args: { mode: 'loop', size: 'sm', byline: false } };
