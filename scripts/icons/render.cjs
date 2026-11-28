/**
 * Gera os ícones do myrooms (`[m]_` em Space Mono) para todas as plataformas.
 * Renderiza HTML com o Electron do workspace desktop, sem dependências novas.
 *
 *   pnpm icons
 *
 * Roda o Electron do workspace desktop; por isso `electron` não é dependência da raiz.
 *
 * Saídas (versionadas): apps/mobile/assets, apps/desktop/resources, apps/admin/public.
 */
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.disableHardwareAcceleration();

const ROOT = path.resolve(__dirname, '../..');
const FONT_FILE = require.resolve(
  '@fontsource/space-mono/files/space-mono-latin-700-normal.woff2',
  {
    paths: [path.join(ROOT, 'packages/design-tokens')],
  },
);
// Embutida em base64: a página (about:blank) não pode ler file:// diretamente.
const FONT = `data:font/woff2;base64,${fs.readFileSync(FONT_FILE).toString('base64')}`;

// Cores de `@myrooms/design-tokens` (tema escuro): bg, fg, muted, border.
const C = { bg: '#0a0a0a', fg: '#e5e5e5', muted: '#737373', border: '#2a2a2a' };

/**
 * @param size lado do PNG
 * @param opts.bg fundo (null = transparente)
 * @param opts.scale altura do texto em fração do lado
 * @param opts.inset recuo do "cartão" (macOS) em fração do lado; 0 = sangria total
 * @param opts.radius raio do cartão em fração do lado (só macOS, por convenção do Dock)
 */
function html(size, { bg = C.bg, scale = 0.3, inset = 0, radius = 0 } = {}) {
  const pad = inset * size;
  const box = `position:absolute;top:${pad}px;left:${pad}px;width:${size - 2 * pad}px;height:${size - 2 * pad}px;box-sizing:border-box;`;
  const card = inset
    ? `${box}border-radius:${radius * size}px;background:${C.bg};border:${Math.max(1, size / 512)}px solid ${C.border};`
    : `${box}background:${bg ?? 'transparent'};`;
  return `<!doctype html><html><head><style>
    @font-face { font-family: 'Space Mono'; font-weight: 700; src: url('${FONT}'); }
    html, body { margin: 0; width: ${size}px; height: ${size}px; background: transparent; overflow: hidden; }
    .card { ${card} display: flex; align-items: center; justify-content: center; }
    .t { font: 700 ${Math.round(size * scale)}px 'Space Mono'; color: ${C.fg}; letter-spacing: -0.02em;
         line-height: 1; transform: translateY(-4%); white-space: pre; }
    .c { color: ${C.muted}; }
  </style></head><body><div class="card"><span class="t">[m]<span class="c">_</span></span></div></body></html>`;
}

const JOBS = [
  // Mobile (Expo): ícone opaco e foreground do adaptive icon (Android mascara sozinho).
  { out: 'apps/mobile/assets/icon.png', size: 1024, opts: { scale: 0.3 } },
  { out: 'apps/mobile/assets/adaptive-icon.png', size: 1024, opts: { bg: null, scale: 0.2 } },
  { out: 'apps/mobile/assets/splash-icon.png', size: 1024, opts: { bg: null, scale: 0.22 } },
  // Desktop (electron-builder converte o PNG em .icns): cartão no grid do macOS (824/1024).
  {
    out: 'apps/desktop/resources/icon.png',
    size: 1024,
    opts: { scale: 0.24, inset: 0.0977, radius: 0.18 },
  },
  // Admin (favicon + atalho iOS).
  { out: 'apps/admin/public/favicon-32.png', size: 32, opts: { scale: 0.34 } },
  { out: 'apps/admin/public/favicon-192.png', size: 192, opts: { scale: 0.3 } },
  { out: 'apps/admin/public/apple-touch-icon.png', size: 180, opts: { scale: 0.3 } },
];

app.whenReady().then(async () => {
  // Uma janela só (criar várias em sequência falha ao navegar); o conteúdo é reescrito por ícone.
  const max = Math.max(...JOBS.map((j) => j.size));
  const win = new BrowserWindow({
    width: max,
    height: max,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    useContentSize: true,
    webPreferences: { offscreen: true },
  });
  await win.loadURL('about:blank');
  for (const { out, size, opts } of JOBS) {
    const doc = JSON.stringify(html(size, opts));
    await win.webContents.executeJavaScript(
      `document.open(); document.write(${doc}); document.close(); document.fonts.load("700 64px 'Space Mono'").then(() => document.fonts.ready).then(() => true)`,
    );
    await new Promise((r) => setTimeout(r, 200));
    const image = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
    const file = path.join(ROOT, out);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, image.resize({ width: size, height: size }).toPNG());
    process.stdout.write(`${out} (${size}px)\n`);
  }
  win.destroy();
  app.quit();
});
