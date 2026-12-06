import { fileURLToPath } from 'node:url';
import type { StorybookConfig } from '@storybook/react-vite';
import tailwindcss from '@tailwindcss/vite';
import type { Plugin, PluginOption } from 'vite';

const RN_SHIM = fileURLToPath(new URL('./react-native-shim.ts', import.meta.url));

/**
 * O react-docgen segue `extends TextProps` até o `react-native/index.js` (sintaxe Flow) e quebra.
 * Os componentes do ui-native não precisam de tabela de props, então ele os ignora.
 */
const skipNative = (id: string) => id.includes('/packages/ui-native/');

function withoutNativeDocgen(plugins: PluginOption[]): PluginOption[] {
  return plugins.map((plugin) => {
    if (!plugin || typeof plugin !== 'object' || Array.isArray(plugin)) {
      return plugin;
    }
    const named = plugin as Plugin;
    if (named.name !== 'storybook:react-docgen-plugin' || !named.transform) {
      return plugin;
    }
    const original = named.transform;
    const handler = typeof original === 'function' ? original : original.handler;
    const wrapped: Plugin['transform'] = function (this: unknown, code, id, options) {
      return skipNative(id)
        ? null
        : (handler as (...args: unknown[]) => unknown).call(this, code, id, options);
    } as Plugin['transform'];
    return { ...named, transform: wrapped };
  });
}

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
  viteFinal: (cfg) => ({
    ...cfg,
    plugins: [...withoutNativeDocgen(cfg.plugins ?? []), tailwindcss()],
    optimizeDeps: {
      ...cfg.optimizeDeps,
      include: [...(cfg.optimizeDeps?.include ?? []), 'react-native-web'],
    },
    // Telas do mobile (`@myrooms/ui-native`) renderizadas com react-native-web.
    resolve: {
      ...cfg.resolve,
      alias: { ...cfg.resolve?.alias, 'react-native': RN_SHIM },
      // O ui-native fixa o React do React Native; no Storybook todos usam a cópia do web.
      dedupe: ['react', 'react-dom'],
    },
  }),
};

export default config;
