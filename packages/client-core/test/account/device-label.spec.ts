import { describe, expect, it } from 'vitest';
import { deviceLabel, ipLabel, relativeTime } from '../../src/account/device-label';

/** User-agents reais gravados pelos apps na tabela `sessions` (conferidos no banco de dev). */
const UA = {
  desktopMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) @myrooms/desktop/0.1.0 Chrome/158.0.0.0 Electron/40.0.0 Safari/537.36',
  desktopWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) @myrooms/desktop/0.1.0 Chrome/158.0.0.0 Electron/40.0.0 Safari/537.36',
  desktopLinux:
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) @myrooms/desktop/0.1.0 Chrome/158.0.0.0 Electron/40.0.0 Safari/537.36',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1',
  chromeMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
  chromeAndroid:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
  firefoxWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:130.0) Gecko/20100101 Firefox/130.0',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
};

describe('deviceLabel', () => {
  it.each([
    ['desktop no Mac', UA.desktopMac, 'myrooms desktop · macOS'],
    ['desktop no Windows', UA.desktopWindows, 'myrooms desktop · Windows'],
    ['desktop no Linux', UA.desktopLinux, 'myrooms desktop · Linux'],
    [
      '32. o app desktop vence o "Chrome" que o Electron também declara',
      UA.desktopMac,
      'myrooms desktop · macOS',
    ],
  ])('%s', (_name, ua, label) => {
    expect(deviceLabel(ua)).toBe(label);
  });

  it.each([
    ['33. Safari no iPhone', UA.safariIphone, 'Safari · iPhone'],
    ['Chrome no Mac', UA.chromeMac, 'Chrome · macOS'],
    ['Chrome no Android (Android vence Linux)', UA.chromeAndroid, 'Chrome · Android'],
    ['Firefox no Windows', UA.firefoxWindows, 'Firefox · Windows'],
    ['Edge no Windows (Edge vence Chrome)', UA.edgeWindows, 'Edge · Windows'],
    ['Safari no Mac', UA.safariMac, 'Safari · macOS'],
    [
      'Safari no iPad',
      'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      'Safari · iPad',
    ],
    [
      'Opera no Windows (Opera vence Chrome)',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0',
      'Opera · Windows',
    ],
  ])('%s', (_name, ua, label) => {
    expect(deviceLabel(ua)).toBe(label);
  });

  it.each([null, undefined, '', '   ', 'curl/8.0', 'okhttp/4.12'])(
    '34. %j vira "dispositivo desconhecido"',
    (ua) => {
      expect(deviceLabel(ua)).toBe('dispositivo desconhecido');
    },
  );

  it('só o sistema conhecido, sem navegador reconhecido', () => {
    expect(deviceLabel('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36')).toBe('Android');
  });
});

describe('ipLabel', () => {
  it.each([
    [null, 'desconhecido'],
    [undefined, 'desconhecido'],
    ['', 'desconhecido'],
    ['127.0.0.1', 'este computador'],
    ['::1', 'este computador'],
    ['::ffff:127.0.0.1', 'este computador'],
    ['203.0.113.7', '203.0.113.7'],
    ['2001:db8::1', '2001:db8::1'],
  ])('35. %j vira %s', (ip, label) => {
    expect(ipLabel(ip)).toBe(label);
  });
});

describe('relativeTime', () => {
  const now = new Date('2026-12-06T12:00:00Z');
  const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
  const Min = 60_000;
  const Hour = 60 * Min;

  it('36. menos de um minuto: agora', () => {
    expect(relativeTime(ago(0), now)).toBe('agora');
    expect(relativeTime(ago(59_000), now)).toBe('agora');
  });

  it('minutos', () => {
    expect(relativeTime(ago(Min), now)).toBe('há 1 min');
    expect(relativeTime(ago(5 * Min), now)).toBe('há 5 min');
    expect(relativeTime(ago(59 * Min), now)).toBe('há 59 min');
  });

  it('horas', () => {
    expect(relativeTime(ago(Hour), now)).toBe('há 1 h');
    expect(relativeTime(ago(23 * Hour), now)).toBe('há 23 h');
  });

  it('ontem: de 24 h a menos de 48 h', () => {
    expect(relativeTime(ago(24 * Hour), now)).toBe('ontem');
    expect(relativeTime(ago(47 * Hour), now)).toBe('ontem');
  });

  it('mais antigo: a data (dd/mm/aaaa)', () => {
    expect(relativeTime('2026-11-20T12:00:00Z', now)).toBe('20/11/2026');
    expect(relativeTime('2025-01-05T12:00:00Z', now)).toBe('05/01/2025');
  });

  it('nunca no futuro: relógio adiantado vira agora', () => {
    expect(relativeTime(new Date(now.getTime() + 10 * Min).toISOString(), now)).toBe('agora');
  });

  it('data inválida não quebra', () => {
    expect(relativeTime('não é data', now)).toBe('desconhecido');
  });
});
