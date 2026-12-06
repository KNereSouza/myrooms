import type { ReactNode } from 'react';
import { cx } from '../lib/cx';

export interface AppShellProps {
  /** Topo da barra lateral (a marca). */
  brand?: ReactNode;
  /** Os `NavItem`s de primeiro nível. */
  nav: ReactNode;
  /** Rodapé da barra lateral (presença, conexão). */
  footer?: ReactNode;
  /** Nome acessível da navegação principal. */
  navLabel?: string | undefined;
  children: ReactNode;
  className?: string | undefined;
}

/**
 * Estrutura do app desktop: barra lateral fixa à esquerda (marca, destinos, rodapé) e a área
 * principal à direita. A ordem do DOM é a ordem visual, então o foco por teclado a segue.
 */
export function AppShell({
  brand,
  nav,
  footer,
  navLabel = 'principal',
  children,
  className,
}: AppShellProps) {
  return (
    <div className={cx('flex min-h-screen bg-transparent text-fg', className)}>
      <aside className="flex w-56 shrink-0 flex-col gap-6 border-r border-border p-4">
        {brand ? <div>{brand}</div> : null}
        <nav aria-label={navLabel} className="flex flex-col gap-1">
          {nav}
        </nav>
        {footer ? <div className="mt-auto flex flex-col gap-3">{footer}</div> : null}
      </aside>
      <main className="min-w-0 flex-1 p-6">{children}</main>
    </div>
  );
}
