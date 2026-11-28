import type { Meta, StoryObj } from '@storybook/react-vite';
import { Loading } from './loading';

const meta = {
  title: 'Feedback/Loading',
  component: Loading,
} satisfies Meta<typeof Loading>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Cursor: Story = {};

export const WithLabel: Story = { args: { label: 'conectando à sala...' } };
