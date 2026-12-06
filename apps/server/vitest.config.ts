import { defineConfig } from 'vitest/config';

/**
 * Dois projetos (honeycomb: a maior parte dos testes é de integração).
 * - `unit`: `*.spec.ts`, rápido, sem Docker.
 * - `integration`: `*.int.spec.ts`, Postgres e Valkey reais via testcontainers (precisa de Docker).
 */
export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      // `src/features/*/index.ts` são só barris; `testing/` é o harness dos testes.
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.spec.ts', 'src/testing/**', 'src/index.ts', 'src/**/index.ts'],
      reporter: ['text', 'json-summary', 'lcov'],
      // Catraca: só sobe. Medido no passo 3 da Fase 1 (friends): 95,3% linhas, 90,4% branches.
      thresholds: { lines: 95, statements: 95, functions: 90, branches: 90 },
    },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['src/**/*.spec.ts'],
          exclude: ['src/**/*.int.spec.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['src/**/*.int.spec.ts'],
          globalSetup: ['./src/testing/global-setup.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
