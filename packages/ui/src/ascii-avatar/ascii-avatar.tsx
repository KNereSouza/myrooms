import type { HTMLAttributes } from 'react';
import { cx } from '../lib/cx';
import { getAvatar } from './avatars';

export interface AsciiAvatarProps extends HTMLAttributes<HTMLDivElement> {
  /** Id do usuário (UUID) ou índice. O mesmo seed sempre gera o mesmo emoticon. */
  seed: string | number;
  /** Nome para leitores de tela. Sem ele, o avatar é decorativo. */
  name?: string | undefined;
  size?: 'sm' | 'md' | 'lg' | undefined;
  /** Borda `fg` — ex.: participante falando. */
  active?: boolean | undefined;
}

const SIZE = {
  sm: 'size-8 text-2xs',
  md: 'size-10 text-xs',
  lg: 'size-16 text-sm',
} as const;

/** Tile quadrado com hairline e um emoticon ASCII `muted`. O único avatar do sistema. */
export function AsciiAvatar({
  seed,
  name,
  size = 'md',
  active = false,
  className,
  ...rest
}: AsciiAvatarProps) {
  return (
    <div
      {...(name ? { role: 'img', 'aria-label': name } : { 'aria-hidden': true })}
      className={cx(
        'flex shrink-0 select-none items-center justify-center border font-mono transition-colors',
        active ? 'border-fg text-fg' : 'border-border text-muted',
        SIZE[size],
        className,
      )}
      {...rest}
    >
      {getAvatar(seed)}
    </div>
  );
}
