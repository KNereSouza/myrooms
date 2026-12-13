#!/usr/bin/env node
/** `pnpm clean`: apaga o que o build gera (dist, out, coverage, storybook-static, .turbo). */
import { readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GENERATED = ['dist', 'out', 'coverage', 'storybook-static', '.turbo'];

const targets = [
  ROOT,
  ...['apps', 'packages'].flatMap((group) =>
    readdirSync(join(ROOT, group), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => join(ROOT, group, entry.name)),
  ),
];

for (const dir of targets) {
  for (const name of GENERATED) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}
process.stdout.write('Limpo (dist, out, coverage, storybook-static, .turbo).\n');
