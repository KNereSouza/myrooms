import { defineConfig } from 'vitest/config';

// crypto-core é a base do E2EE: cobertura mínima alta, verificada no CI (`pnpm test:coverage`).
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      // Catraca: só sobe. Medido na Fase 3 (anexos): 98,4% linhas, 100% funções, 95,7% branches.
      thresholds: { lines: 98, functions: 100, statements: 98, branches: 95 },
    },
  },
});
