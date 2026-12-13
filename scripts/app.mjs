#!/usr/bin/env node
/**
 * myrooms — atalho único para subir a stack e rodar os apps.
 *
 *   pnpm app                 menu interativo
 *   pnpm app <comando> [--no-build]
 *
 * Comandos: dev | dev:ios | dev:android | up | down | mac | android | ios | doctor
 * --no-build  reabre o último build sem recompilar (mac/android/ios/dev:ios/dev:android)
 */
import { spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MOBILE = join(ROOT, 'apps/mobile');
const DESKTOP = join(ROOT, 'apps/desktop');
const BUNDLE_ID = 'dev.myrooms.app';

// ── saída ─────────────────────────────────────────────────────────────────────
const c = (code) => (s) => (process.stdout.isTTY ? `\x1b[${code}m${s}\x1b[0m` : s);
const bold = c('1');
const green = c('32');
const red = c('31');
const yellow = c('33');
const dim = c('2');
const say = (msg = '') => process.stdout.write(`${msg}\n`);
const step = (msg) => say(`\n${bold('▶')} ${bold(msg)}`);
const ok = (msg) => say(`  ${green('✔')} ${msg}`);
const warn = (msg) => say(`  ${yellow('!')} ${msg}`);
const fail = (msg) => {
  say(`\n${red('✖')} ${msg}`);
  process.exit(1);
};

// ── processos ─────────────────────────────────────────────────────────────────
/** Executa e mostra a saída; aborta em erro. */
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: ROOT, ...opts });
  if (r.status !== 0) {
    fail(`Falhou: ${cmd} ${args.join(' ')}`);
  }
}

/** Executa e retorna stdout (ou null em erro), sem mostrar nada. */
function capture(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', cwd: ROOT, ...opts });
  return r.status === 0 ? r.stdout.trim() : null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const has = (cmd) => capture('which', [cmd]) !== null;

// ── detecção de ambiente ──────────────────────────────────────────────────────
function androidEnv() {
  const sdk =
    process.env.ANDROID_HOME ??
    process.env.ANDROID_SDK_ROOT ??
    join(homedir(), 'Library/Android/sdk');
  let javaHome = process.env.JAVA_HOME;
  if (!javaHome && capture('/usr/libexec/java_home', []) === null) {
    const jbr = '/Applications/Android Studio.app/Contents/jbr/Contents/Home';
    if (existsSync(jbr)) {
      javaHome = jbr;
    }
  }
  const env = { ...process.env, ANDROID_HOME: sdk };
  if (javaHome) {
    env.JAVA_HOME = javaHome;
  }
  return {
    sdk,
    javaHome,
    env,
    adb: join(sdk, 'platform-tools/adb'),
    emulator: join(sdk, 'emulator/emulator'),
  };
}

function simulatorGuiApp() {
  const dev = capture('xcode-select', ['-p']);
  if (!dev) {
    return null;
  }
  const candidates = [
    join(dev, '../Applications/DeviceHub.app'), // Xcode 27+
    join(dev, 'Applications/Simulator.app'), // Xcode ≤ 26
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

// ── comandos ──────────────────────────────────────────────────────────────────
function ensureEnvFile() {
  const env = join(ROOT, '.env');
  if (!existsSync(env)) {
    copyFileSync(join(ROOT, '.env.example'), env);
    warn(
      '.env criado a partir do .env.example — preencha OAuth e INITIAL_ADMIN_EMAIL para fazer login.',
    );
  }
}

/** Espera o Postgres ficar saudável (o `compose --wait` quebra com o init do SeaweedFS, que sai com 0). */
async function waitPostgres() {
  for (let i = 0; i < 40; i++) {
    const health = capture('docker', [
      'compose',
      '-f',
      'infra/docker-compose.yml',
      '--env-file',
      '.env',
      'ps',
      '--format',
      '{{.Name}} {{.Health}}',
    ]);
    if (health?.split('\n').some((l) => l.includes('postgres') && l.includes('healthy'))) {
      return;
    }
    await sleep(2000);
  }
  fail('O Postgres não ficou saudável a tempo.');
}

/** Infra no ar e banco migrado: o que todo modo de desenvolvimento precisa. */
async function prepare() {
  step('Infra (Postgres, Valkey, LiveKit, SeaweedFS)');
  if (capture('docker', ['info']) === null) {
    fail('Docker não está rodando. Abra o Docker Desktop.');
  }
  ensureEnvFile();
  run('docker', ['compose', '-f', 'infra/docker-compose.yml', '--env-file', '.env', 'up', '-d']);
  await waitPostgres();
  ok('infra no ar');

  step('Migrations');
  process.loadEnvFile(join(ROOT, '.env'));
  run('pnpm', ['--filter', '@myrooms/server', 'db:migrate']);
  ok('banco atualizado');
}

async function up() {
  await prepare();
  step('Server (:3000) + Admin (:5174) em modo dev — Ctrl+C para parar');
  run('pnpm', ['turbo', 'run', 'dev', '--filter=@myrooms/server', '--filter=@myrooms/admin']);
}

/**
 * Tudo em recarga rápida, num terminal só: server (`tsx watch` reinicia ao salvar), admin e desktop
 * (`electron-vite dev`: HMR no renderer, incluindo `packages/ui`, `client-core` e `shared-types`;
 * reinício automático do main/preload). O mobile tem seus próprios comandos (`dev:ios`, `dev:android`).
 */
async function devAll() {
  await prepare();
  step('Server + Admin + Desktop em modo dev (recarga rápida) — Ctrl+C para parar');
  run('pnpm', [
    'turbo',
    'run',
    'dev',
    '--filter=@myrooms/server',
    '--filter=@myrooms/admin',
    '--filter=@myrooms/desktop',
  ]);
}

function down() {
  step('Parando a infra (os dados são mantidos)');
  run('docker', ['compose', '-f', 'infra/docker-compose.yml', '--env-file', '.env', 'down']);
  ok('infra parada');
}

function mac({ build }) {
  const arm = process.arch === 'arm64';
  const app = join(DESKTOP, 'release', arm ? 'mac-arm64' : 'mac', 'myrooms.app');
  if (build) {
    step(`Empacotando o desktop para macOS (${arm ? 'Apple Silicon' : 'Intel'})`);
    run('pnpm', ['--filter', '@myrooms/desktop', arm ? 'package:mac' : 'package:mac:x64']);
  }
  if (!existsSync(app)) {
    fail('Nenhum build encontrado. Rode sem --no-build.');
  }
  step('Abrindo myrooms.app');
  run('open', [app]);
  ok(`aberto · .dmg em ${dim('apps/desktop/release/')}`);
}

/**
 * Um dispositivo por vez: emulador Android + simulador iOS + build nativo juntos esquentam a
 * máquina e fazem o emulador falhar ao iniciar.
 */
function stopIosSimulators() {
  const booted = capture('xcrun', ['simctl', 'list', 'devices', 'booted']) ?? '';
  if (!/\(Booted\)/.test(booted)) {
    return;
  }
  warn('desligando simuladores iOS (um dispositivo por vez)');
  capture('xcrun', ['simctl', 'shutdown', 'all']);
}

function stopAndroid() {
  const a = androidEnv();
  if (!existsSync(a.adb)) {
    return;
  }
  const emulators = (capture(a.adb, ['devices'], { env: a.env }) ?? '')
    .split('\n')
    .filter((l) => l.startsWith('emulator-'))
    .map((l) => l.split('\t')[0] ?? '');
  const gradle = join(MOBILE, 'android/gradlew');
  if (emulators.length === 0 && !existsSync(gradle)) {
    return;
  }
  if (emulators.length > 0) {
    warn('desligando o emulador Android (um dispositivo por vez)');
  }
  for (const id of emulators) {
    capture(a.adb, ['-s', id, 'emu', 'kill'], { env: a.env });
  }
  if (existsSync(gradle)) {
    capture(gradle, ['--stop'], { cwd: join(MOBILE, 'android'), env: a.env });
  }
}

/** Liga o emulador (se não houver dispositivo) e devolve o ambiente do SDK. */
function startAndroidEmulator() {
  stopIosSimulators();
  const a = androidEnv();
  if (!existsSync(a.adb)) {
    fail(`Android SDK não encontrado em ${a.sdk}. Instale pelo Android Studio.`);
  }
  if (!a.javaHome && capture('/usr/libexec/java_home', []) === null) {
    fail('JDK não encontrado. Instale o Android Studio (traz um JDK) ou defina JAVA_HOME.');
  }

  // Liga o emulador primeiro: ele boota enquanto o build roda.
  const devices = () =>
    (capture(a.adb, ['devices'], { env: a.env }) ?? '')
      .split('\n')
      .slice(1)
      .filter((l) => l.trim().endsWith('device'));
  if (devices().length === 0) {
    const avd = (capture(a.emulator, ['-list-avds'], { env: a.env }) ?? '')
      .split('\n')
      .find(Boolean);
    if (!avd) {
      fail('Nenhum emulador criado. Crie um em Android Studio → Device Manager.');
    }
    step(`Ligando o emulador ${avd}`);
    spawn(a.emulator, ['-avd', avd, '-no-snapshot-save', '-no-boot-anim'], {
      env: a.env,
      detached: true,
      stdio: 'ignore',
    }).unref();
  } else {
    ok('dispositivo Android já conectado');
  }
  return a;
}

/** Espera o dispositivo terminar de iniciar e liga `localhost:porta` do aparelho ao Mac. */
/**
 * Portas do Mac que o app precisa alcançar por `localhost`: a API e o armazenamento S3 (o servidor
 * assina as URLs de anexo com `S3_ENDPOINT`, `localhost:8333`, e o upload/download vai direto ao bucket).
 */
const ANDROID_PORTS = [3000, 8333];

async function waitAndroid(a, ports) {
  step('Aguardando o dispositivo');
  run(a.adb, ['wait-for-device'], { env: a.env });
  for (let i = 0; i < 90; i++) {
    if (capture(a.adb, ['shell', 'getprop', 'sys.boot_completed'], { env: a.env }) === '1') {
      break;
    }
    await sleep(2000);
  }
  ok('pronto');
  // localhost:<porta> dentro do aparelho → localhost:<porta> do Mac (API, retorno do OAuth, S3, Metro).
  for (const port of ports) {
    capture(a.adb, ['reverse', `tcp:${port}`, `tcp:${port}`], { env: a.env });
  }
}

async function android({ build }) {
  const a = startAndroidEmulator();
  const apk = join(MOBILE, 'android/app/build/outputs/apk/release/app-release.apk');
  if (build) {
    step('Compilando o APK de release (a primeira vez demora alguns minutos)');
    // `localhost` mesmo no emulador: o `adb reverse` abaixo leva a porta até o Mac. Assim o app
    // e o retorno do OAuth (que volta para BETTER_AUTH_URL = localhost) usam o mesmo endereço.
    const env = {
      ...a.env,
      EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
    };
    run('pnpm', ['--filter', '@myrooms/mobile', 'build:android'], { env });
  }
  if (!existsSync(apk)) {
    fail('Nenhum APK encontrado. Rode sem --no-build.');
  }

  await waitAndroid(a, ANDROID_PORTS);

  step('Instalando e abrindo');
  run(a.adb, ['install', '-r', apk], { env: a.env });
  run(a.adb, ['shell', 'monkey', '-p', BUNDLE_ID, '-c', 'android.intent.category.LAUNCHER', '1'], {
    env: a.env,
    stdio: 'ignore',
  });
  ok('myrooms aberto no Android');
}

/**
 * Escolhe o simulador: o nome pedido (`--device` / MYROOMS_IOS_DEVICE) ou, por padrão, o
 * "iPhone NN Pro" mais recente — evita modelos especiais (ex.: telas duplas) que vêm
 * primeiro na lista.
 */
function pickIphone(all, wanted) {
  const iphones = all.filter((d) => d.name.startsWith('iPhone'));
  if (wanted) {
    const match = iphones.find((d) => d.name.toLowerCase() === wanted.toLowerCase());
    if (!match) {
      fail(
        `Simulador "${wanted}" não encontrado. Disponíveis: ${iphones.map((d) => d.name).join(', ')}`,
      );
    }
    return match;
  }
  const version = (d) => Number(/^iPhone (\d+)/.exec(d.name)?.[1] ?? 0);
  const pros = iphones
    .filter((d) => /^iPhone \d+ Pro$/.test(d.name))
    .sort((a, b) => version(b) - version(a));
  return pros[0] ?? iphones.sort((a, b) => version(b) - version(a))[0];
}

/** Liga o simulador escolhido (desligando os outros) e abre a janela gráfica. */
function bootIosSimulator() {
  step('Simulador');
  const list = JSON.parse(
    capture('xcrun', ['simctl', 'list', 'devices', 'available', '-j']) ?? '{}',
  );
  const all = Object.values(list.devices ?? {}).flat();
  const device = pickIphone(all, cliOpts.device ?? process.env.MYROOMS_IOS_DEVICE);
  if (!device) {
    fail('Nenhum simulador de iPhone disponível. Crie um no Xcode.');
  }
  // Um dispositivo por vez: desliga outros simuladores ligados.
  for (const d of all) {
    if (d.state === 'Booted' && d.udid !== device.udid) {
      capture('xcrun', ['simctl', 'shutdown', d.udid]);
    }
  }
  if (device.state !== 'Booted') {
    run('xcrun', ['simctl', 'boot', device.udid]);
  }
  ok(device.name);
  const gui = simulatorGuiApp();
  if (gui) {
    run('open', [gui]);
  } else {
    warn('App gráfico do simulador não encontrado; rodando sem janela.');
  }
  return device;
}

function ios({ build }) {
  if (!has('xcrun')) {
    fail('Xcode não encontrado. Instale pela App Store.');
  }
  if (build && !has('pod')) {
    fail('CocoaPods não encontrado. Rode: brew install cocoapods');
  }
  stopAndroid();

  const app = join(MOBILE, 'ios/build/Build/Products/Release-iphonesimulator/myrooms.app');
  if (build) {
    step('Compilando o app iOS para o simulador (a primeira vez demora alguns minutos)');
    run('pnpm', ['--filter', '@myrooms/mobile', 'build:ios'], {
      env: { ...process.env, LANG: process.env.LANG ?? 'en_US.UTF-8' },
    });
  }
  if (!existsSync(app)) {
    fail('Nenhum build encontrado. Rode sem --no-build.');
  }

  const device = bootIosSimulator();

  step('Instalando e abrindo');
  run('xcrun', ['simctl', 'install', device.udid, app]);
  run('xcrun', ['simctl', 'launch', device.udid, BUNDLE_ID], { stdio: 'ignore' });
  ok(`myrooms aberto no ${device.name}`);
}

const EXPO_ENV = {
  ...process.env,
  EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000',
};

/**
 * iOS com Fast Refresh: o build de **debug** (dev client) é instalado uma vez e o Metro serve o JS.
 * Depois do primeiro build, `--no-build` só abre o app e liga o Metro (sem recompilar o nativo).
 * Só precisa recompilar ao mexer em módulo nativo ou em `app.json`.
 */
async function devIos({ build }) {
  if (!has('xcrun')) {
    fail('Xcode não encontrado. Instale pela App Store.');
  }
  stopAndroid();
  await prepareServer();
  const device = bootIosSimulator();
  step('Metro + app iOS (Fast Refresh) — Ctrl+C para parar');
  const args = build
    ? ['expo', 'run:ios', '--device', device.udid]
    : ['expo', 'start', '--dev-client', '--ios'];
  run('pnpm', ['--filter', '@myrooms/mobile', 'exec', ...args], { env: EXPO_ENV });
}

/** Android com Fast Refresh (mesma ideia do `dev:ios`). */
async function devAndroid({ build }) {
  const a = startAndroidEmulator();
  await prepareServer();
  await waitAndroid(a, [...ANDROID_PORTS, 8081]);
  step('Metro + app Android (Fast Refresh) — Ctrl+C para parar');
  const args = build ? ['expo', 'run:android'] : ['expo', 'start', '--dev-client', '--android'];
  run('pnpm', ['--filter', '@myrooms/mobile', 'exec', ...args], { env: { ...EXPO_ENV, ...a.env } });
}

/** O mobile precisa do servidor: sobe infra e banco; o server em si roda em outro terminal (`pnpm app dev`). */
async function prepareServer() {
  await prepare();
  if (capture('curl', ['-s', '-m', '2', 'http://localhost:3000/health']) === null) {
    warn('o server não está em :3000. Em outro terminal: pnpm --filter @myrooms/server dev');
  }
}

function doctor() {
  step('Verificando pré-requisitos');
  const check = (label, pass, hint) => (pass ? ok(label) : warn(`${label} ${dim(`— ${hint}`)}`));
  const a = androidEnv();
  check(
    `Node ${process.version}`,
    Number(process.versions.node.split('.')[0]) >= 24,
    'precisa ≥ 24',
  );
  check('pnpm', has('pnpm'), 'npm i -g pnpm');
  check('Docker rodando', capture('docker', ['info']) !== null, 'abra o Docker Desktop');
  check('.env', existsSync(join(ROOT, '.env')), 'cp .env.example .env (ou `pnpm app up` cria)');
  check('Xcode', has('xcrun') && capture('xcodebuild', ['-version']) !== null, 'App Store');
  check('CocoaPods', has('pod'), 'brew install cocoapods');
  check('Simulador gráfico', simulatorGuiApp() !== null, 'vem com o Xcode');
  check('Android SDK', existsSync(a.adb), 'Android Studio → SDK Manager');
  check(
    `JDK ${a.javaHome ? dim('(Android Studio)') : ''}`,
    Boolean(a.javaHome) || capture('/usr/libexec/java_home', []) !== null,
    'instale o Android Studio',
  );
  const avds = existsSync(a.emulator) ? capture(a.emulator, ['-list-avds'], { env: a.env }) : null;
  check('Emulador Android', Boolean(avds), 'Android Studio → Device Manager');
  const ndk = join(a.sdk, 'ndk');
  if (existsSync(ndk)) {
    ok(`NDK ${dim(readdirSync(ndk).join(', '))}`);
  }
}

// ── CLI ───────────────────────────────────────────────────────────────────────
const COMMANDS = {
  dev: { desc: 'Tudo em recarga rápida: server + admin + desktop (HMR)', fn: devAll },
  'dev:ios': { desc: 'Mobile iOS com Fast Refresh (dev client + Metro)', fn: devIos },
  'dev:android': { desc: 'Mobile Android com Fast Refresh (dev client + Metro)', fn: devAndroid },
  up: { desc: 'Sobe infra + migrations + server e admin (dev)', fn: up },
  mac: { desc: 'Empacota e abre o app desktop (macOS)', fn: mac },
  android: { desc: 'Compila e abre no emulador Android', fn: android },
  ios: { desc: 'Compila e abre no simulador iOS', fn: ios },
  down: { desc: 'Para a infra (mantém os dados)', fn: down },
  doctor: { desc: 'Verifica pré-requisitos', fn: doctor },
};

async function menu() {
  say(bold('\nmyrooms'));
  const names = Object.keys(COMMANDS);
  names.forEach((n, i) => {
    say(`  ${bold(String(i + 1))}) ${n.padEnd(12)} ${dim(COMMANDS[n].desc)}`);
  });
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`\nEscolha [1-${names.length}]: `)).trim();
  rl.close();
  const name = names[Number(answer) - 1] ?? answer;
  if (!(name in COMMANDS)) {
    fail('Opção inválida.');
  }
  return name;
}

const cliArgs = process.argv.slice(2);
const deviceIndex = cliArgs.indexOf('--device');
const cliOpts = {
  build: !cliArgs.includes('--no-build'),
  device: deviceIndex >= 0 ? cliArgs[deviceIndex + 1] : undefined,
};
const name =
  cliArgs.find((a, i) => !a.startsWith('--') && cliArgs[i - 1] !== '--device') ?? (await menu());
const command = COMMANDS[name];
if (!command) {
  say(`Uso: pnpm app [${Object.keys(COMMANDS).join('|')}] [--no-build]`);
  process.exit(1);
}
await command.fn(cliOpts);
