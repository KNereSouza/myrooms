import type { ThemePreference } from '@myrooms/design-tokens';
import { ChipGroup } from '../chip/chip';

const OPTIONS = [
  { value: 'light', label: 'claro' },
  { value: 'dark', label: 'escuro' },
  { value: 'system', label: 'sistema' },
] as const satisfies ReadonlyArray<{ value: ThemePreference; label: string }>;

export interface ThemeSwitcherProps {
  value: ThemePreference;
  onChange: (value: ThemePreference) => void;
  className?: string | undefined;
}

/** `/claro /escuro /sistema`. Combine com `useThemePreference()`. */
export function ThemeSwitcher({ value, onChange, className }: ThemeSwitcherProps) {
  return (
    <ChipGroup
      label="tema"
      options={OPTIONS}
      value={value}
      onChange={onChange}
      className={className}
    />
  );
}
