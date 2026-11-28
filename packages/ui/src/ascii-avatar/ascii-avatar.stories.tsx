import type { Meta, StoryObj } from '@storybook/react-vite';
import { AsciiAvatar } from './ascii-avatar';
import { AVATARS } from './avatars';

const meta = {
  title: 'Identidade/AsciiAvatar',
  component: AsciiAvatar,
  args: { seed: '3f2b8c1e-9a4d-4f7e-8b21-6c0d5e9a1f33', name: 'kaua' },
  argTypes: { size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] } },
} satisfies Meta<typeof AsciiAvatar>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Speaking: Story = { args: { active: true } };

export const Sizes: Story = {
  render: (args) => (
    <div className="flex items-end gap-3">
      <AsciiAvatar {...args} size="sm" />
      <AsciiAvatar {...args} size="md" />
      <AsciiAvatar {...args} size="lg" />
    </div>
  ),
};

export const Palette: Story = {
  render: () => (
    <div className="grid grid-cols-8 gap-2 sm:grid-cols-16">
      {AVATARS.map((_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: paleta estática, índice é a identidade
        <AsciiAvatar key={i} seed={i} size="sm" />
      ))}
    </div>
  ),
};
