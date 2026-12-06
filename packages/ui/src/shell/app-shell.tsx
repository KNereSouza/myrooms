import type { ReactNode } from 'react';
import { Button } from '../button/button';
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
  /** Barra lateral escondida (a área principal ocupa tudo e sobra um botão para reabrir). */
  collapsed?: boolean | undefined;
  onCollapsedChange?: ((collapsed: boolean) => void) | undefined;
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
  collapsed = false,
  onCollapsedChange,
  children,
  className,
}: AppShellProps) {
  return (
    <div className={cx('flex min-h-screen bg-transparent text-fg', className)}>
      {collapsed ? null : (
        <aside className="flex w-52 shrink-0 flex-col gap-5 border-r border-border p-4">
          {brand ? <div>{brand}</div> : null}
          <nav aria-label={navLabel} className="flex flex-col gap-1">
            {nav}
          </nav>
          {onCollapsedChange ? (
            <div>
              <Button
                variant="link"
                size="sm"
                brackets={false}
                aria-label="esconder a barra lateral"
                onClick={() => onCollapsedChange(true)}
              >
                « ocultar
              </Button>
            </div>
          ) : null}
          {footer ? <div className="mt-auto flex flex-col gap-3">{footer}</div> : null}
        </aside>
      )}
      <main className="relative min-w-0 flex-1 p-6">
        {collapsed && onCollapsedChange ? (
          <Button
            variant="link"
            size="sm"
            aria-label="mostrar a barra lateral"
            className="mb-4"
            onClick={() => onCollapsedChange(false)}
          >
            menu
          </Button>
        ) : null}
        {children}
      </main>
    </div>
  );
}
