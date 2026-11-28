import type { ButtonHTMLAttributes } from 'react';
import { cx } from '../lib/cx';

export interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Rótulo sem a barra — o componente renderiza `/label`. */
  label: string;
  active?: boolean | undefined;
}

/** Filtro ou modo com prefixo de barra: `/todas`, `/online`. Ativo = borda e texto `fg`. */
export function Chip({ label, active = false, className, type = 'button', ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cx(
        'cursor-pointer border px-2 py-0.5 font-mono text-xs lowercase transition-colors outline-none',
        'disabled:cursor-default disabled:opacity-30',
        active
          ? 'border-fg text-fg'
          : 'border-border text-muted hover:border-fg hover:text-fg focus-visible:border-fg focus-visible:text-fg',
        className,
      )}
      {...rest}
    >
      /{label}
    </button>
  );
}

export interface ChipGroupProps<T extends string> {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  /** Nome acessível do grupo (legenda visível só para leitores de tela). */
  label: string;
  className?: string | undefined;
}

/** Grupo de chips de seleção única (ex.: tema, filtro de lista). */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: ChipGroupProps<T>) {
  return (
    <fieldset className={cx('m-0 flex min-w-0 flex-wrap gap-1.5 border-0 p-0', className)}>
      <legend className="sr-only">{label}</legend>
      {options.map((o) => (
        <Chip
          key={o.value}
          label={o.label}
          active={o.value === value}
          onClick={() => onChange(o.value)}
        />
      ))}
    </fieldset>
  );
}
