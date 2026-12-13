import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      // Catraca: só sobe. Medido na Fase 4 (ícones da chamada): 98% linhas, 97,5% funções, 92,3% branches.
      thresholds: { lines: 97, functions: 97, statements: 97, branches: 92 },
    },
  },
});
