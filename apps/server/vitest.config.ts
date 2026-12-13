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
      // Só o código de produção (`src/`); os testes e o harness ficam em `test/`.
      include: ['src/**/*.ts'],
      exclude: [
        'src/index.ts',
        // Pontos de entrada finos (só ligam as peças); a lógica fica em `features/` e é testada lá.
        'src/scripts/**',
        'src/**/index.ts',
      ],
      reporter: ['text', 'json-summary', 'lcov'],
      // Catraca: só sobe. Medido na Fase 3 (storage no S3 real): 97,3% linhas, 95,1% funções, 94,5% branches.
      thresholds: { lines: 97, statements: 97, functions: 95, branches: 94 },
    },
    projects: [
      {
        test: {
          name: 'unit',
          include: ['test/**/*.spec.ts'],
          exclude: ['test/**/*.int.spec.ts'],
        },
      },
      {
        test: {
          name: 'integration',
          include: ['test/**/*.int.spec.ts'],
          globalSetup: ['./test/support/global-setup.ts'],
          testTimeout: 30_000,
          hookTimeout: 120_000,
        },
      },
    ],
  },
});
