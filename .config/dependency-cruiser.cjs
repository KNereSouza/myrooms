/**
 * Fronteiras da arquitetura (.agents/rules/architecture.md), verificadas automaticamente.
 * Fica em .config/ e é passado com --config pelo script `pnpm arch`.
 *
 *   pnpm arch          # roda no pre-push, no verify.sh e no CI
 *
 * Os caminhos `features/` cobrem `apps/<app>/src/features` e `apps/desktop/renderer/src/features`.
 */

// apps/<app>/(renderer/)?src/
const APP_SRC = '^apps/([^/]+)/(?:renderer/)?src/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Dependência circular. Extraia o que é comum para shared/ ou para um pacote.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'packages-not-to-apps',
      severity: 'error',
      comment: 'packages/* nunca importam apps/* (architecture.md §1).',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'apps-isolated',
      severity: 'error',
      comment: 'Um app não importa código de outro app. Compartilhe via packages/.',
      from: { path: '^apps/([^/]+)/' },
      to: { path: '^apps/', pathNot: '^apps/$1/' },
    },
    {
      name: 'feature-isolation',
      severity: 'error',
      comment:
        'Uma feature só importa outra pela superfície pública (features/<x>/index.ts) — architecture.md §2.',
      from: { path: `${APP_SRC}features/([^/]+)/` },
      to: {
        path: `${APP_SRC}features/[^/]+/`,
        pathNot: [`${APP_SRC}features/$2/`, `${APP_SRC}features/[^/]+/index\\.tsx?$`],
      },
    },
    {
      name: 'shared-not-to-feature-internals',
      severity: 'error',
      comment: 'shared/ só pode tocar features pelo index.ts (tipos públicos), nunca por internos.',
      from: { path: `${APP_SRC}shared/` },
      to: {
        path: `${APP_SRC}features/[^/]+/`,
        pathNot: `${APP_SRC}features/[^/]+/index\\.tsx?$`,
      },
    },
    {
      name: 'electron-main-not-to-renderer',
      severity: 'error',
      comment:
        'O processo main e o renderer só conversam pelo IPC (bridge-types.ts), não por import.',
      from: { path: '^apps/desktop/main/' },
      to: { path: '^apps/desktop/renderer/' },
    },
    {
      name: 'design-system-agnostic',
      severity: 'error',
      comment: 'Design system não conhece domínio: sem shared-types, crypto-core ou media-core.',
      from: { path: '^packages/(ui|ui-native|design-tokens)/' },
      to: { path: '^packages/(shared-types|crypto-core|media-core)/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: '(^|/)(node_modules|dist|out|build|coverage|storybook-static|\\.turbo|\\.expo)/|^apps/mobile/(ios|android)/',
    },
    // TypeScript 7.0 não expõe a API que o dependency-cruiser usa; o SWC lê TS/TSX nativamente.
    parser: 'swc',
    tsPreCompilationDeps: true,
    combinedDependencies: true,
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['module', 'main', 'types', 'typings'],
      extensions: ['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.cjs', '.json'],
    },
    reporterOptions: { text: { highlightFocused: true } },
  },
};
