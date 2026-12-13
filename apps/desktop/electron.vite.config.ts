import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'electron-vite';
import { loadEnv } from 'vite';
import { allowLiveKitInDev } from './renderer/dev-csp';

export default defineConfig({
  main: {
    build: {
      outDir: 'out/main',
      rollupOptions: { input: { index: resolve(import.meta.dirname, 'main/index.ts') } },
    },
  },
  preload: {
    build: {
      outDir: 'out/preload',
      // Preload em CJS para funcionar com `sandbox: true`.
      rollupOptions: {
        input: { index: resolve(import.meta.dirname, 'main/preload.ts') },
        output: { format: 'cjs', entryFileNames: '[name].cjs' },
      },
    },
  },
  renderer: {
    root: 'renderer',
    envDir: resolve(import.meta.dirname, '../..'),
    plugins: [
      react(),
      tailwindcss(),
      {
        // Só no servidor de dev: a CSP de produção não muda.
        name: 'myrooms:dev-csp',
        apply: 'serve',
        transformIndexHtml: (html) => {
          const env = loadEnv('development', resolve(import.meta.dirname, '../..'), '');
          return allowLiveKitInDev(html, env.LIVEKIT_PUBLIC_URL || env.LIVEKIT_URL);
        },
      },
    ],
    server: { port: 5173, strictPort: true },
    build: {
      outDir: 'out/renderer',
      rollupOptions: { input: { index: resolve(import.meta.dirname, 'renderer/index.html') } },
    },
  },
});
