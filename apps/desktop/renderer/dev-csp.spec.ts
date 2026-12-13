import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allowLocalNetworkInDev } from './dev-csp';

const html = readFileSync(resolve(import.meta.dirname, 'index.html'), 'utf8');
const connectSrc = (page: string) => /connect-src ([^;"]+)/.exec(page)?.[1]?.split(' ') ?? [];

/** Em dev o LiveKit fica num IP da rede (o celular precisa alcançá-lo); em produção é `wss://`. */
describe('allowLocalNetworkInDev', () => {
  it('libera http e ws para qualquer host da rede no connect-src', () => {
    const dev = connectSrc(allowLocalNetworkInDev(html));

    expect(dev).toContain('http://*:*');
    expect(dev).toContain('ws://*:*');
  });

  it('mantém o que já valia e não mexe nas outras diretivas', () => {
    const dev = allowLocalNetworkInDev(html);

    expect(connectSrc(dev)).toEqual(expect.arrayContaining(connectSrc(html)));
    expect(dev).toContain("script-src 'self';");
    expect(dev).toContain("worker-src 'self' blob:");
  });

  it('a CSP de produção (o index.html) continua sem http e ws abertos', () => {
    expect(connectSrc(html)).not.toContain('http://*:*');
    expect(connectSrc(html)).not.toContain('ws://*:*');
  });

  it('uma página sem connect-src fica como está', () => {
    expect(allowLocalNetworkInDev('<p>oi</p>')).toBe('<p>oi</p>');
  });
});
