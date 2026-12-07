import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      // Catraca: só sobe.
      thresholds: { lines: 99, functions: 100, statements: 99, branches: 98 },
    },
  },
});
