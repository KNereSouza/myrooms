import type { Meta, StoryObj } from '@storybook/react-vite';
import { NavItem } from './nav-item';

const meta = {
  title: 'Navegação/NavItem',
  component: NavItem,
  args: { href: '#/amigos', label: 'amigos' },
} satisfies Meta<typeof NavItem>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};
export const Active: Story = { args: { active: true } };
export const ComBadge: Story = {
  args: { badge: '99+', badgeDescription: 'mais de 99 pedidos' },
};
