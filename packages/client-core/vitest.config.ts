import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      // Catraca: só sobe. Medido na Fase 3 (anexos): 100% linhas e funções, 98,5% branches.
      thresholds: { lines: 100, functions: 100, statements: 100, branches: 98 },
    },
  },
});
