import { withThemeByDataAttribute } from '@storybook/addon-themes';
import type { Preview } from '@storybook/react-vite';
import { PhoneFrame } from './phone-frame';
import './preview.css';

const preview: Preview = {
  decorators: [
    (Story, { parameters }) =>
      (parameters as { phone?: boolean }).phone ? (
        <PhoneFrame>
          <Story />
        </PhoneFrame>
      ) : (
        <Story />
      ),
    withThemeByDataAttribute({
      themes: { claro: 'light', escuro: 'dark' },
      defaultTheme: 'escuro',
      attributeName: 'data-theme',
      parentSelector: 'html',
    }),
  ],
  parameters: {
    layout: 'padded',
    backgrounds: { disable: true },
    controls: { expanded: true },
    a11y: { test: 'error' },
  },
  tags: ['autodocs'],
};

export default preview;
