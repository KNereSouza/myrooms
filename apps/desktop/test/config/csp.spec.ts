import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Spec `chamadas.md`, item 59: a CSP deixa o worker do E2EE e a conexão ao LiveKit, e só isso. */
const html = readFileSync(resolve(import.meta.dirname, '../../renderer/index.html'), 'utf8');
const csp = /http-equiv="Content-Security-Policy"\s+content="([^"]+)"/.exec(html)?.[1] ?? '';
const directive = (name: string) =>
  csp
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith(`${name} `)) ?? '';

describe('CSP do renderer', () => {
  it('59. o worker do E2EE (empacotado, ou blob) pode rodar', () => {
    expect(directive('worker-src')).toBe("worker-src 'self' blob:");
  });

  it('59. a conexão ao LiveKit (ws e wss) e à API é permitida', () => {
    expect(directive('connect-src')).toContain('wss:');
    expect(directive('connect-src')).toContain('ws://localhost:*');
  });

  it('script segue só do próprio app: sem eval nem script inline', () => {
    expect(directive('script-src')).toBe("script-src 'self'");
  });

  it('o resto continua fechado por padrão', () => {
    expect(directive('default-src')).toBe("default-src 'self'");
  });
});
