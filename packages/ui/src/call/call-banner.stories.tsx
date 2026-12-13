import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CallBanner } from './call-banner';

const meta = {
  title: 'Chamada/Faixa na conversa',
  component: CallBanner,
  parameters: { layout: 'padded' },
  args: { label: 'em chamada · Bia, Caio', onJoin: fn() },
} satisfies Meta<typeof CallBanner>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Active: Story = {};

/** Já está em outra chamada: `[entrar]` fica desligado. */
export const AlreadyInACall: Story = { args: { disabled: true } };

export const LongList: Story = {
  args: { label: 'em chamada · Bia, Caio, Duda, Edu, Fabi, Gabi, Helena, Igor, Júlia' },
};
