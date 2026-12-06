import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { type AllowlistEntry, AllowlistScreen } from './allowlist-screen';

const ENTRIES: AllowlistEntry[] = [
  { id: '1', email: 'admin@exemplo.com', role: 'admin', createdAt: '2026-11-20T12:00:00Z' },
  { id: '2', email: 'ana@exemplo.com', role: 'user', createdAt: '2026-11-28T09:30:00Z' },
  { id: '3', email: 'bruno@exemplo.com', role: 'user', createdAt: '2026-12-01T18:45:00Z' },
];

const meta = {
  title: 'Telas/Admin/Allowlist',
  component: AllowlistScreen,
  parameters: { layout: 'fullscreen' },
  args: {
    userEmail: 'admin@exemplo.com',
    entries: ENTRIES,
    busy: false,
    onInvite: fn((): Promise<string | null> => Promise.resolve(null)),
    onRemove: fn((): Promise<string | null> => Promise.resolve(null)),
    onSignOut: fn(),
  },
} satisfies Meta<typeof AllowlistScreen>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Lista com o próprio admin (sem `remover`) e outras pessoas convidadas. */
export const WithEntries: Story = {};

export const Loading: Story = { args: { entries: null } };

export const Empty: Story = { args: { entries: [] } };

export const LoadFailed: Story = {
  args: { entries: null, error: 'falha de conexão com o servidor' },
};

/** O servidor recusa o convite (e-mail já está na lista). */
export const InviteRejected: Story = {
  args: {
    onInvite: fn((): Promise<string | null> => Promise.resolve('este e-mail já está na lista')),
  },
};

export const Busy: Story = { args: { busy: true } };

/** Clique em `remover` para ver a confirmação; a falha aparece sob o título da lista. */
export const RemoveFails: Story = {
  args: {
    onRemove: fn((): Promise<string | null> => Promise.resolve('não foi possível remover agora')),
  },
};
