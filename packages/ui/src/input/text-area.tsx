import { type ReactNode, type TextareaHTMLAttributes, useId } from 'react';
import { cx } from '../lib/cx';
import { FieldChrome } from './field';
import { CONTROL_CLASS, describedBy } from './field-styles';

export interface TextAreaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode | undefined;
  hint?: ReactNode | undefined;
  error?: ReactNode | undefined;
}

/** Área de texto com o mesmo comportamento do `Input`. Sem redimensionamento manual. */
export function TextArea({ label, hint, error, id, rows = 3, className, ...rest }: TextAreaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldChrome id={fieldId} label={label} hint={hint} error={error}>
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, error, hint)}
        className={cx(CONTROL_CLASS, 'resize-none', className)}
        {...rest}
      />
    </FieldChrome>
  );
}
