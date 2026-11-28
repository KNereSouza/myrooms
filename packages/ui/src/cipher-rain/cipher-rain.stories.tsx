import type { Meta, StoryObj } from '@storybook/react-vite';
import { CipherRain } from './cipher-rain';

const meta = {
  title: 'Identidade/CipherRain',
  component: CipherRain,
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Story) => (
      <div className="relative h-screen bg-bg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof CipherRain>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Dense: Story = { args: { columns: 28, seed: 42 } };
