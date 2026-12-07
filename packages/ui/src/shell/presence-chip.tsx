import { ChipGroup } from '../chip/chip';
import { cx } from '../lib/cx';

export type OwnPresenceChoice = 'online' | 'away';

export interface PresenceChipProps {
  value: OwnPresenceChoice;
  onChange: (value: OwnPresenceChoice) => void;
  /** Conexão em tempo real aberta. Sem ela, o estado mostrado ainda não vale para os amigos. */
  connected: boolean;
  className?: string | undefined;
}

const OPTIONS = [
  { value: 'online', label: 'online' },
  { value: 'away', label: 'ausente' },
] as const;

/** Presença da própria pessoa: seletor `/online` `/ausente` e, sem conexão, o aviso em texto. */
export function PresenceChip({ value, onChange, connected, className }: PresenceChipProps) {
  return (
    <div className={cx('flex flex-col gap-2', className)}>
      <ChipGroup label="sua presença" value={value} onChange={onChange} options={OPTIONS} />
      {connected ? null : (
        <p role="status" className="m-0 font-mono text-xs text-danger">
          {'> sem conexão em tempo real'}
        </p>
      )}
    </div>
  );
}
