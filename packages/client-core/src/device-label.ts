/** Sistema operacional declarado no user-agent (Android e iOS antes de Linux e macOS). */
function platformOf(ua: string): string | null {
  if (/iPhone/.test(ua)) {
    return 'iPhone';
  }
  if (/iPad/.test(ua)) {
    return 'iPad';
  }
  if (/Android/.test(ua)) {
    return 'Android';
  }
  if (/Windows/.test(ua)) {
    return 'Windows';
  }
  if (/Macintosh/.test(ua)) {
    return 'macOS';
  }
  if (/Linux|X11/.test(ua)) {
    return 'Linux';
  }
  return null;
}

/** Navegador declarado (Edge e Opera dizem "Chrome" também; Chrome diz "Safari"). */
function browserOf(ua: string): string | null {
  if (/Edg\//.test(ua)) {
    return 'Edge';
  }
  if (/OPR\//.test(ua)) {
    return 'Opera';
  }
  if (/Firefox\//.test(ua)) {
    return 'Firefox';
  }
  if (/Chrome\/|CriOS\//.test(ua)) {
    return 'Chrome';
  }
  if (/Safari\//.test(ua)) {
    return 'Safari';
  }
  return null;
}

const UNKNOWN_DEVICE = 'dispositivo desconhecido';

/**
 * Nome curto do aparelho a partir do `User-Agent` (melhor esforço): `myrooms desktop · macOS`,
 * `Safari · iPhone`. O app desktop se anuncia como `@myrooms/desktop/<versão>` e vence o "Chrome"
 * que o Electron também declara.
 */
export function deviceLabel(userAgent: string | null | undefined): string {
  const ua = userAgent?.trim();
  if (!ua) {
    return UNKNOWN_DEVICE;
  }
  const platform = platformOf(ua);
  if (ua.includes('@myrooms/desktop/')) {
    return platform ? `myrooms desktop · ${platform}` : 'myrooms desktop';
  }
  const browser = browserOf(ua);
  if (browser && platform) {
    return `${browser} · ${platform}`;
  }
  return browser ?? platform ?? UNKNOWN_DEVICE;
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost']);

/** IP para mostrar: o de loopback é "este computador" (dev); sem IP, "desconhecido". */
export function ipLabel(ip: string | null | undefined): string {
  const value = ip?.trim();
  if (!value) {
    return 'desconhecido';
  }
  return LOOPBACK.has(value) ? 'este computador' : value;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const two = (n: number) => String(n).padStart(2, '0');

/** `há 5 min`, `há 3 h`, `ontem` ou a data. Nunca no futuro (relógio adiantado vira `agora`). */
export function relativeTime(iso: string, now: Date): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) {
    return 'desconhecido';
  }
  const elapsed = now.getTime() - then.getTime();
  if (elapsed < MINUTE) {
    return 'agora';
  }
  if (elapsed < HOUR) {
    return `há ${Math.floor(elapsed / MINUTE)} min`;
  }
  if (elapsed < DAY) {
    return `há ${Math.floor(elapsed / HOUR)} h`;
  }
  if (elapsed < 2 * DAY) {
    return 'ontem';
  }
  return `${two(then.getDate())}/${two(then.getMonth() + 1)}/${then.getFullYear()}`;
}
