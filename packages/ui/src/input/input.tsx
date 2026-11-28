import { type InputHTMLAttributes, type ReactNode, useId } from 'react';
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
}

/** Campo de texto transparente com hairline; o foco troca a borda para `fg`, sem anel. */
export function Input({ label, hint, error, id, className, ...rest }: InputProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldChrome id={fieldId} label={label} hint={hint} error={error}>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        className={cx(CONTROL_CLASS, className)}
        {...rest}
      />
    </FieldChrome>
  );
}
