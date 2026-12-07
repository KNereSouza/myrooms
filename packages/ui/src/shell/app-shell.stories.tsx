import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { Heading } from '../heading/heading';
import { AppShell } from './app-shell';
import { NavItem } from './nav-item';
import { ProfileOverview } from './profile-overview';
import { SubNav } from './sub-nav';

const meta = {
  title: 'Telas/Navegação/AppShell',
  component: AppShell,
  parameters: { layout: 'fullscreen' },
  args: {
    brand: <strong>myrooms</strong>,
    onCollapsedChange: fn(),
    nav: (
      <>
        <NavItem href="#/amigos" label="amigos" active badge="2" badgeDescription="2 pedidos" />
        <NavItem href="#/salas" label="salas" />
        <NavItem href="#/conta" label="conta" />
      </>
    ),
    footer: (
      <ProfileOverview
        userId="user-ana"
        name="Ana Souza"
        email="ana@exemplo.com"
        value="online"
        onChange={fn()}
        connected
      />
    ),
    children: <Heading level={1}>amigos</Heading>,
  },
} satisfies Meta<typeof AppShell>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Recolhida: Story = { args: { collapsed: true, onCollapsedChange: fn() } };

export const SemConexao: Story = {
  args: {
    footer: (
      <ProfileOverview
        userId="user-ana"
        name="Ana Souza"
        value="away"
        onChange={fn()}
        connected={false}
      />
    ),
  },
};

export const ComSubNav: Story = {
  args: {
    children: (
      <div className="flex flex-col gap-4">
        <Heading level={1}>conta</Heading>
        <SubNav
          label="conta"
          activeId="sessoes"
          items={[
            { id: 'perfil', label: 'perfil', href: '#/conta/perfil' },
            { id: 'sessoes', label: 'sessões', href: '#/conta/sessoes' },
            { id: 'chave', label: 'chave', href: '#/conta/chave' },
            { id: 'preferencias', label: 'preferências', href: '#/conta/preferencias' },
          ]}
        />
      </div>
    ),
  },
};
