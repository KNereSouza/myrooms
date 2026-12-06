import { badgeLabel } from '@myrooms/client-core';
import { AppShell, Backdrop, NavItem, PresenceChip, Wordmark } from '@myrooms/ui';
import { Outlet, useLocation } from 'react-router';
import { useStore } from 'zustand';
import { useServices } from '../shared/services/index';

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

  return (
    <>
      <Backdrop variant="dots" position="fixed" />
      <AppShell
        brand={<Wordmark mode="static" size="sm" />}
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
          <PresenceChip value={ownPresence} onChange={setOwnPresence} connected={connected} />
        }
      >
        <Outlet />
      </AppShell>
    </>
  );
}
