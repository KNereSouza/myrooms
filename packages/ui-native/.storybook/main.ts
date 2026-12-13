import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/react-vite';

const RN_SHIM = fileURLToPath(new URL('./react-native-shim.ts', import.meta.url));
const SVG_SHIM = fileURLToPath(new URL('./svg-shim.tsx', import.meta.url));
const BLUR_SHIM = fileURLToPath(new URL('./expo-blur-shim.tsx', import.meta.url));

/**
 * Storybook do mobile: os componentes React Native renderizados no navegador com `react-native-web`.
 * É uma aproximação (sem animação nativa, teclado ou gestos); o visual final vale no simulador.
 */
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: ['@storybook/addon-themes'],
  // O ui-native usa o React do React Native (19.3.0), sem relação com o do web.
  core: { disableTelemetry: true },
  // Os tipos vêm do `react-native` (Flow); a tabela de props não é gerada para o mobile.
  typescript: { reactDocgen: false },
  viteFinal: (cfg) => ({
    ...cfg,
    optimizeDeps: {
      ...cfg.optimizeDeps,
      include: [...(cfg.optimizeDeps?.include ?? []), 'react-native-web'],
    },
    resolve: {
      ...cfg.resolve,
      alias: {
        ...cfg.resolve?.alias,
        'react-native': RN_SHIM,
        'react-native-svg': SVG_SHIM,
        'expo-blur': BLUR_SHIM,
      },
    },
  }),
};

export default config;
