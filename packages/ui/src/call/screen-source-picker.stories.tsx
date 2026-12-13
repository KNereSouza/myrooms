import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { ScreenSourcePicker } from './screen-source-picker';

/** Miniatura de mentira (1x1 transparente): o seletor real recebe a do sistema. */
const THUMB = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const meta = {
  title: 'Chamada/Seletor de tela',
  component: ScreenSourcePicker,
  parameters: { layout: 'fullscreen' },
  args: {
    open: true,
    onPick: fn(),
    onCancel: fn(),
    sources: [
      { id: 'screen:1', name: 'tela 1', kind: 'screen', thumbnail: THUMB },
      { id: 'screen:2', name: 'tela 2', kind: 'screen', thumbnail: THUMB },
      { id: 'window:10', name: 'figma — planta da casa', kind: 'window', thumbnail: THUMB },
      { id: 'window:11', name: 'terminal — myrooms', kind: 'window', thumbnail: THUMB },
    ],
  },
} satisfies Meta<typeof ScreenSourcePicker>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Cada opção tem miniatura e **nome em texto** (a miniatura é decorativa). `[cancelar]` não é erro. */
export const Default: Story = {};
export const Loading: Story = { args: { sources: [], loading: true } };
export const Empty: Story = { args: { sources: [] } };
