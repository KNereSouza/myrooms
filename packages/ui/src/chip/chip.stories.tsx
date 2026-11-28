import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Chip, ChipGroup } from './chip';

const meta = {
  title: 'Ações/Chip',
  component: Chip,
  args: { label: 'online' },
} satisfies Meta<typeof Chip>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Idle: Story = {};

export const Active: Story = { args: { active: true } };

export const Group: Story = {
  render: function GroupStory() {
    const [value, setValue] = useState<'all' | 'online' | 'pending'>('all');
    return (
      <ChipGroup
        label="filtrar amigos"
        value={value}
        onChange={setValue}
        options={[
          { value: 'all', label: 'todos' },
          { value: 'online', label: 'online' },
          { value: 'pending', label: 'pendentes' },
        ]}
      />
    );
  },
};
