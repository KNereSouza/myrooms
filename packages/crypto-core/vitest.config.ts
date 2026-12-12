import { defineConfig } from 'vitest/config';

// crypto-core é a base do E2EE: cobertura mínima alta, verificada no CI (`pnpm test:coverage`).
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      thresholds: { lines: 95, functions: 95, statements: 95, branches: 88 },
    },
  },
});
