import { Heading, SubNav } from '@myrooms/ui';
import { Outlet, useLocation } from 'react-router';

const SECTIONS = [
  { id: 'perfil', label: 'perfil', href: '#/conta/perfil' },
  { id: 'sessoes', label: 'sessões', href: '#/conta/sessoes' },
  { id: 'chave', label: 'chave', href: '#/conta/chave' },
  { id: 'preferencias', label: 'preferências', href: '#/conta/preferencias' },
] as const;

/** Conta: seções (perfil, sessões, chave, preferências) como sub-navegação; a ativa vem da rota. */
export function AccountScreen() {
  const { pathname } = useLocation();
  const active = SECTIONS.find((s) => pathname.endsWith(`/${s.id}`))?.id ?? 'perfil';
  return (
    <section className="flex flex-col gap-6">
      <Heading level={1}>conta</Heading>
      <SubNav label="seções da conta" items={SECTIONS} activeId={active} />
      <Outlet />
    </section>
  );
}
