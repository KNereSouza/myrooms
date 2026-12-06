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
      // Catraca: só sobe. Medido no passo 6 da Fase 1 (friends): 95,7% linhas, 91,7% branches.
      thresholds: { lines: 95, statements: 95, functions: 92, branches: 91 },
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
