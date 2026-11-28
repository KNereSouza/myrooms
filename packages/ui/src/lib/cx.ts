type ClassValue = string | false | null | undefined;

/** Junta classes ignorando valores falsy. `className` do consumidor é sempre o último. */
export function cx(...values: ClassValue[]): string {
  return values.filter(Boolean).join(' ');
}
