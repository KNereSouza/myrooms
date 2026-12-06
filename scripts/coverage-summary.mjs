// Lê `coverage/coverage-summary.json` de cada workspace e imprime uma tabela em Markdown.
// Uso (CI): node scripts/coverage-summary.mjs >> "$GITHUB_STEP_SUMMARY"
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const roots = ['apps', 'packages'];
const rows = [];

for (const root of roots) {
  for (const name of readdirSync(root)) {
    const file = join(root, name, 'coverage', 'coverage-summary.json');
    if (!existsSync(file)) {
      continue;
    }
    const { total } = JSON.parse(readFileSync(file, 'utf8'));
    if (total.lines.pct === 'Unknown') {
      continue;
    }
    const pct = (k) => `${total[k].pct}%`;
    rows.push(
      `| \`${root}/${name}\` | ${pct('lines')} | ${pct('branches')} | ${pct('functions')} | ${pct('statements')} |`,
    );
  }
}

const lines = ['## Cobertura de testes', ''];
if (rows.length === 0) {
  lines.push('Nenhum relatório de cobertura encontrado.');
} else {
  lines.push(
    '| Pacote | Linhas | Branches | Funções | Statements |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
  );
}
process.stdout.write(`${lines.join('\n')}\n`);
