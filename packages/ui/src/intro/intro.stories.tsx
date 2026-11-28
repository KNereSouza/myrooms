import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Intro } from './intro';

const meta = {
  title: 'Identidade/Intro',
  component: Intro,
  parameters: { layout: 'fullscreen' },
  args: { onDone: fn() },
} satisfies Meta<typeof Intro>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

/** Sessão ainda carregando: depois da revelação, segura em `> conectando..._`. */
export const WaitingForSession: Story = { args: { ready: false } };
