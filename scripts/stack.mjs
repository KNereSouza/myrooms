#!/usr/bin/env node
/**
 * myrooms — a stack em containers (infra + server + admin), para staging e para testar o empacotamento.
 * O dia a dia de desenvolvimento continua em `pnpm app dev` (recarga rápida, sem rebuild de imagem).
 *
 *   pnpm stack <comando> [serviço...]
 *
 *   up        sobe tudo (constrói as imagens se mudaram) e espera ficar saudável
 *   infra     sobe só a infraestrutura (Postgres, Valkey, LiveKit, SeaweedFS)
 *   down      derruba (mantém os volumes)
 *   reset     derruba E apaga os volumes (banco, filas e arquivos) — pede confirmação
 *   build     só constrói as imagens (myrooms-server, myrooms-admin)
 *   logs      segue os logs (opcional: nomes de serviços)
 *   ps        mostra o estado dos serviços
 *   migrate   roda as migrations dentro da imagem do server
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const INFRA = ['-f', 'infra/docker-compose.yml'];
const FULL = [...INFRA, '-f', 'infra/docker-compose.app.yml'];
const ENV = existsSync(join(ROOT, '.env'))
  ? ['--env-file', '.env']
  : ['--env-file', '.env.example'];

const say = (msg = '') => process.stdout.write(`${msg}\n`);
const fail = (msg) => {
  process.stderr.write(`✖ ${msg}\n`);
  process.exit(1);
};

function compose(files, args) {
  const r = spawnSync('docker', ['compose', ...files, ...ENV, ...args], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (r.error?.code === 'ENOENT') {
    fail('Docker não encontrado. Instale o Docker Desktop (ou o engine) e tente de novo.');
  }
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} [s/N] `);
  rl.close();
  return /^s(im)?$/i.test(answer.trim());
}

const [command, ...rest] = process.argv.slice(2);

switch (command) {
  case 'up':
    compose(FULL, ['up', '-d', '--build', '--wait', ...rest]);
    say('\nServer em http://localhost:3000 · Admin em http://localhost:5174');
    break;
  case 'infra':
    compose(INFRA, ['up', '-d', '--wait']);
    break;
  case 'down':
    compose(FULL, ['down', '--remove-orphans']);
    break;
  case 'reset':
    if (await confirm('Isso apaga banco, Valkey e arquivos (volumes). Continuar?')) {
      compose(FULL, ['down', '--volumes', '--remove-orphans']);
    } else {
      say('Cancelado.');
    }
    break;
  case 'build':
    compose(FULL, ['build', ...rest]);
    break;
  case 'logs':
    compose(FULL, ['logs', '-f', '--tail', '100', ...rest]);
    break;
  case 'ps':
    compose(FULL, ['ps', '-a']);
    break;
  case 'migrate':
    compose(FULL, ['run', '--rm', 'migrate']);
    break;
  default:
    say(
      'Uso: pnpm stack <up|infra|down|reset|build|logs|ps|migrate> [serviço...]\n' +
        '     (veja o cabeçalho de scripts/stack.mjs)',
    );
    process.exit(command ? 1 : 0);
}
