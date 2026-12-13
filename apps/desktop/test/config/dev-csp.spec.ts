import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allowLiveKitInDev } from '../../renderer/dev-csp';

const html = readFileSync(resolve(import.meta.dirname, '../../renderer/index.html'), 'utf8');
const connectSrc = (page: string) => /connect-src ([^;"]+)/.exec(page)?.[1]?.split(' ') ?? [];

/** Em dev o LiveKit fica num IP da rede (o celular precisa alcançá-lo); em produção é `wss://`. */
describe('allowLiveKitInDev', () => {
  it('libera só o endereço do LiveKit (ws e http, mesma porta) no connect-src', () => {
    const dev = connectSrc(allowLiveKitInDev(html, 'ws://192.168.101.17:7880'));

    expect(dev).toContain('ws://192.168.101.17:7880');
    expect(dev).toContain('http://192.168.101.17:7880');
  });

  it('wss vira também https (a validação do LiveKit vai por http(s))', () => {
    const dev = connectSrc(allowLiveKitInDev(html, 'wss://livekit.exemplo.dev'));

    expect(dev).toContain('wss://livekit.exemplo.dev');
    expect(dev).toContain('https://livekit.exemplo.dev');
  });

  it('não abre curinga: nenhum host fora o do LiveKit', () => {
    const dev = connectSrc(allowLiveKitInDev(html, 'ws://192.168.101.17:7880'));

    expect(dev.filter((source) => source.includes('*') && !source.endsWith(':*'))).toEqual([]);
    expect(dev).not.toContain('http://*:*');
    expect(dev).not.toContain('ws://*:*');
  });

  it('mantém o que já valia e não mexe nas outras diretivas', () => {
    const dev = allowLiveKitInDev(html, 'ws://192.168.101.17:7880');

    expect(connectSrc(dev)).toEqual(expect.arrayContaining(connectSrc(html)));
    expect(dev).toContain("script-src 'self';");
    expect(dev).toContain("worker-src 'self' blob:");
  });

  it('sem endereço, ou com endereço inválido, a CSP fica como está', () => {
    expect(allowLiveKitInDev(html, undefined)).toBe(html);
    expect(allowLiveKitInDev(html, '')).toBe(html);
    expect(allowLiveKitInDev(html, 'isso não é url')).toBe(html);
  });

  it('a CSP de produção (o index.html) não tem endereço de LiveKit nenhum', () => {
    expect(connectSrc(html).some((s) => /\d+\.\d+\.\d+\.\d+/.test(s))).toBe(false);
  });

  it('uma página sem connect-src fica como está', () => {
    expect(allowLiveKitInDev('<p>oi</p>', 'ws://192.168.101.17:7880')).toBe('<p>oi</p>');
  });
});
