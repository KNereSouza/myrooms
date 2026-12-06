import { cx } from '../lib/cx';

export interface SubNavItem {
  id: string;
  label: string;
  href: string;
}

export interface SubNavProps {
  /** Nome acessível da navegação (`conta`). */
  label: string;
  items: readonly SubNavItem[];
  /** `id` do item ativo. */
  activeId: string;
  className?: string | undefined;
}

/** Navegação secundária (seções da Conta): links em linha, o ativo com borda `fg`. */
export function SubNav({ label, items, activeId, className }: SubNavProps) {
  return (
    <nav aria-label={label} className={className}>
      <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id}>
              <a
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'border-b py-1 font-mono text-sm lowercase no-underline outline-none transition-colors',
                  active
                    ? 'border-fg text-fg'
                    : 'border-transparent text-muted hover:text-fg focus-visible:border-fg focus-visible:text-fg',
                )}
              >
                {item.label}
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
