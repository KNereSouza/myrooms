import type { StorybookConfig } from '@storybook/react-vite';
import tailwindcss from '@tailwindcss/vite';

const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: [
    '@storybook/addon-docs',
    '@storybook/addon-a11y',
    '@storybook/addon-themes',
    // Servidor MCP em http://localhost:6006/mcp (ver `.mcp.json` na raiz do repo).
    '@storybook/addon-mcp',
  ],
  core: { disableTelemetry: true },
  // Storybook do mobile (`packages/ui-native`), exibido na mesma barra lateral. Precisa estar rodando
  // (`pnpm dev` sobe os dois).
  refs: { mobile: { title: 'Mobile', url: 'http://localhost:6007' } },
  viteFinal: (cfg) => ({
    ...cfg,
    plugins: [...(cfg.plugins ?? []), tailwindcss()],
  }),
};

export default config;
