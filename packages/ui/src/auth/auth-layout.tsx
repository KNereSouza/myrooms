import type { HTMLAttributes } from 'react';
import { CipherRain } from '../cipher-rain/cipher-rain';
import { cx } from '../lib/cx';
import { Wordmark } from '../wordmark/wordmark';

export type AuthLayoutProps = HTMLAttributes<HTMLElement>;

/** Moldura das telas de acesso: chuva de ciphertext nas laterais, wordmark com feixe e o painel. */
export function AuthLayout({ children, className, ...rest }: AuthLayoutProps) {
  return (
    <main
      className={cx(
        'relative flex min-h-screen flex-col items-center justify-center gap-10 overflow-hidden bg-bg px-10 py-12',
        className,
      )}
      {...rest}
    >
      <CipherRain />
      <Wordmark mode="loop" size="md" className="relative" />
      <div className="relative w-full max-w-sm animate-zen-in">{children}</div>
    </main>
  );
}
