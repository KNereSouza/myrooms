import { type InputHTMLAttributes, type ReactNode, useId, useState } from 'react';
import { cx } from '../lib/cx';
import { FieldChrome } from './field';
import { CONTROL_CLASS, describedBy } from './field-styles';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Rótulo curto em minúsculas, acima do campo. */
  label?: ReactNode | undefined;
  /** Dica exibida como `> dica` abaixo do campo. */
  hint?: ReactNode | undefined;
  /** Mensagem de erro (`> erro` em `danger`); marca o campo como inválido. */
  error?: ReactNode | undefined;
  /** Em `type="password"`: mostra `[ver]`/`[ocultar]` dentro do campo. */
  revealable?: boolean | undefined;
  /** Controla se o texto está visível (padrão: o campo cuida disso sozinho, oculto). */
  revealed?: boolean | undefined;
  onRevealedChange?: ((revealed: boolean) => void) | undefined;
}

/**
 * Campo de texto com fundo `bg` translúcido e blur, hairline; o foco troca a borda para `fg`, sem
 * anel. Senhas podem ser reveladas com `revealable`.
 */
export function Input({
  label,
  hint,
  error,
  id,
  className,
  type,
  revealable = false,
  revealed,
  onRevealedChange,
  ...rest
}: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const [ownRevealed, setOwnRevealed] = useState(false);
  const canReveal = revealable && type === 'password';
  const visible = revealed ?? ownRevealed;
  const toggle = () => {
    setOwnRevealed(!visible);
    onRevealedChange?.(!visible);
  };
  return (
    <FieldChrome id={fieldId} label={label} hint={hint} error={error}>
      <div className="relative">
        <input
          id={fieldId}
          type={canReveal && visible ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fieldId, error, hint)}
          className={cx(CONTROL_CLASS, canReveal && 'pr-24', className)}
          {...rest}
        />
        {canReveal ? (
          <button
            type="button"
            aria-pressed={visible}
            aria-controls={fieldId}
            onClick={toggle}
            className="absolute inset-y-0 right-3 cursor-pointer font-mono text-xs lowercase text-muted outline-none transition-colors hover:text-fg focus-visible:text-fg focus-visible:underline underline-offset-4"
          >
            {visible ? '[ocultar]' : '[ver]'}
          </button>
        ) : null}
      </div>
    </FieldChrome>
  );
}
