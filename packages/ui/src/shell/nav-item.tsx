import type { AnchorHTMLAttributes } from 'react';
import { cx } from '../lib/cx';
import { Badge } from './badge';

export interface NavItemProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'children'> {
  /** Rótulo em minúsculas (`amigos`). */
  label: string;
  /** Destino atual: `aria-current="page"` e texto `fg`. */
  active?: boolean | undefined;
  /** Contador já formatado (`badgeLabel`). */
  badge?: string | null | undefined;
  /** Leitura do contador para leitores de tela (`2 pedidos`). */
  badgeDescription?: string | undefined;
}

/**
 * Item da barra lateral: `> amigos [2]`. É um link comum (`href`), então funciona com o roteador
 * por hash sem acoplar o design system a ele. Ativo = `fg` e `aria-current`; foco visível.
 */
export function NavItem({
  label,
  active = false,
  badge,
  badgeDescription,
  className,
  ...rest
}: NavItemProps) {
  return (
    <a
      aria-current={active ? 'page' : undefined}
      className={cx(
        'flex items-center gap-2 border-l-2 py-1.5 pl-3 font-mono text-sm lowercase no-underline outline-none transition-colors',
        active
          ? 'border-fg text-fg'
          : 'border-transparent text-muted hover:text-fg focus-visible:border-fg focus-visible:text-fg',
        className,
      )}
      {...rest}
    >
      <span aria-hidden="true">{active ? '>' : ' '}</span>
      <span>{label}</span>
      {badge ? (
        <>
          <Badge label={badge} aria-hidden="true" className="ml-auto" />
          {badgeDescription ? <span className="sr-only">{`, ${badgeDescription}`}</span> : null}
        </>
      ) : null}
    </a>
  );
}
