import { badgeLabel } from '@myrooms/client-core';
import { AppShell, Backdrop, NavItem, ProfileOverview } from '@myrooms/ui';
import { useState } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useStore } from 'zustand';
import { useSession } from '../shared/api/index';
import { useServices } from '../shared/services/index';

const COLLAPSED_KEY = 'myrooms:sidebar-collapsed';

const ITEMS = [
  { id: 'amigos', label: 'amigos' },
  { id: 'salas', label: 'salas' },
  { id: 'conta', label: 'conta' },
] as const;

/**
 * Casca do app logado: barra lateral fixa (amigos, salas, conta), o contador de pedidos, a presença
 * própria e o aviso de "sem conexão". As telas entram pelo `Outlet`.
 */
export function Shell() {
  const { friends, ownPresence, setOwnPresence } = useServices();
  const incoming = useStore(friends, (s) => s.friends.list.incoming.length);
  const connected = useStore(friends, (s) => s.connected);
  const { pathname } = useLocation();
  const { user } = useSession();
  const [collapsed, setCollapsedState] = useState(
    () => localStorage.getItem(COLLAPSED_KEY) === '1',
  );
  const setCollapsed = (value: boolean) => {
    localStorage.setItem(COLLAPSED_KEY, value ? '1' : '0');
    setCollapsedState(value);
  };

  return (
    <>
      <Backdrop variant="dots" position="fixed" />
      <AppShell
        brand={<span className="font-mono text-sm font-bold lowercase text-fg">myrooms</span>}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        nav={ITEMS.map((item) => {
          const badge = item.id === 'amigos' ? badgeLabel(incoming) : null;
          return (
            <NavItem
              key={item.id}
              href={`#/${item.id}`}
              label={item.label}
              active={pathname === `/${item.id}` || pathname.startsWith(`/${item.id}/`)}
              badge={badge}
              badgeDescription={incoming === 1 ? '1 pedido' : `${incoming} pedidos`}
            />
          );
        })}
        footer={
          <ProfileOverview
            userId={user?.id ?? ''}
            name={user?.name ?? ''}
            email={user?.email}
            value={ownPresence}
            onChange={setOwnPresence}
            connected={connected}
          />
        }
      >
        <Outlet />
      </AppShell>
    </>
  );
}
