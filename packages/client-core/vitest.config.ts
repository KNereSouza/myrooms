import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      // Catraca: só sobe. Medido na Fase 4 (chamadas): 100% linhas e funções, 98,7% branches.
      thresholds: { lines: 100, functions: 100, statements: 100, branches: 98.5 },
    },
  },
});
