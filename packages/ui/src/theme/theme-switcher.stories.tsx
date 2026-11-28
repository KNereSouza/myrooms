import type { ThemePreference } from '@myrooms/design-tokens';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { fn } from 'storybook/test';
import { ThemeSwitcher } from './theme-switcher';

const meta = {
  title: 'Ações/ThemeSwitcher',
  component: ThemeSwitcher,
  args: { value: 'system', onChange: fn() },
} satisfies Meta<typeof ThemeSwitcher>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Só o controle — no Storybook o tema é trocado pela barra de ferramentas. */
export const Default: Story = {
  render: function SwitcherStory() {
    const [value, setValue] = useState<ThemePreference>('system');
    return <ThemeSwitcher value={value} onChange={setValue} />;
  },
};
