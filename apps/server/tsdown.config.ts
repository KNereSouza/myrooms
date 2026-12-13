import { defineConfig } from 'tsdown';

export default defineConfig({
  entry: ['src/index.ts', 'src/scripts/storage-sweep.ts', 'src/scripts/migrate.ts'],
  format: 'esm',
  platform: 'node',
  target: 'node24',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  dts: false,
  // Pacotes do workspace exportam TS puro: precisam ser embutidos no bundle.
  noExternal: [/^@myrooms\//],
});
