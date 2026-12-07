import type { AutoAway } from '@myrooms/client-core';
import { ChipGroup, Heading, TerminalLine, ThemeSwitcher, useThemePreference } from '@myrooms/ui';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';

const AWAY_OPTIONS = [
  { value: 'desligado', label: 'desligado' },
  { value: '5', label: '5 min' },
  { value: '10', label: '10 min' },
  { value: '30', label: '30 min' },
] as const;

const MOTION_OPTIONS = [
  { value: 'sistema', label: 'seguir o sistema' },
  { value: 'sempre', label: 'reduzir sempre' },
] as const;

const awayValue = (v: AutoAway): (typeof AWAY_OPTIONS)[number]['value'] =>
  v === 'desligado' ? 'desligado' : (String(v) as '5' | '10' | '30');

const toAway = (v: (typeof AWAY_OPTIONS)[number]['value']): AutoAway =>
  v === 'desligado' ? 'desligado' : (Number(v) as AutoAway);

/** Preferências deste aparelho (ficam só aqui): tema, animações e ausente automático. */
export function PreferencesSection() {
  const { preferences: store } = useServices();
  const prefs = useStore(store, (s) => s.preferences);
  const [theme, setTheme] = useThemePreference();

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <section className="flex flex-col gap-3">
        <Heading level={2}>tema</Heading>
        <ThemeSwitcher value={theme} onChange={setTheme} />
      </section>
      <section className="flex flex-col gap-3">
        <Heading level={2}>animações</Heading>
        <ChipGroup
          label="animações"
          options={MOTION_OPTIONS}
          value={prefs.motion}
          onChange={(motion) => void store.getState().update({ motion })}
        />
      </section>
      <section className="flex flex-col gap-3">
        <Heading level={2}>ausente automático</Heading>
        <ChipGroup
          label="ausente automático"
          options={AWAY_OPTIONS}
          value={awayValue(prefs.autoAwayMinutes)}
          onChange={(v) => void store.getState().update({ autoAwayMinutes: toAway(v) })}
        />
        <TerminalLine tone="muted">
          sem usar o computador por esse tempo, seus amigos veem você como ausente.
        </TerminalLine>
      </section>
      <section className="flex flex-col gap-3">
        <Heading level={2}>notificações</Heading>
        <TerminalLine tone="muted">chegam junto com as salas, na próxima fase.</TerminalLine>
      </section>
    </div>
  );
}
