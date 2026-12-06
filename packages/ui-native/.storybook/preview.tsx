import { withThemeByDataAttribute } from '@storybook/addon-themes';
import type { Preview } from '@storybook/react-vite';
import { PhoneFrame } from './phone-frame';
import './fonts';

const preview: Preview = {
  decorators: [
    (Story) => (
      <PhoneFrame>
        <Story />
      </PhoneFrame>
    ),
    withThemeByDataAttribute({
      themes: { claro: 'light', escuro: 'dark' },
      defaultTheme: 'escuro',
      attributeName: 'data-theme',
      parentSelector: 'html',
    }),
  ],
  parameters: {
    layout: 'fullscreen',
    backgrounds: { disable: true },
  },
};

export default preview;
