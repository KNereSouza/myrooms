import { describe, expect, it } from 'vitest';
import { resolveAuthStep } from '../src/auth-step';

const vaultUser = { publicKey: 'pk', role: 'user' };

describe('resolveAuthStep', () => {
  it('mostra a intro até ela terminar, mesmo com sessão', () => {
    expect(resolveAuthStep({ introDone: false, user: vaultUser, unlocked: true })).toBe('intro');
  });

  it('sem sessão pede login', () => {
    expect(resolveAuthStep({ introDone: true, user: null, unlocked: false })).toBe('sign-in');
  });

  it('sessão sem cofre pede a criação da frase-senha', () => {
    expect(resolveAuthStep({ introDone: true, user: { publicKey: null }, unlocked: false })).toBe(
      'passphrase-setup',
    );
    expect(resolveAuthStep({ introDone: true, user: {}, unlocked: false })).toBe(
      'passphrase-setup',
    );
  });

  it('cofre existente sem chave em memória pede o desbloqueio', () => {
    expect(resolveAuthStep({ introDone: true, user: vaultUser, unlocked: false })).toBe('unlock');
  });

  it('cofre existente com chave em memória libera o app', () => {
    expect(resolveAuthStep({ introDone: true, user: vaultUser, unlocked: true })).toBe('ready');
  });

  it('chave em memória não substitui o cofre no servidor', () => {
    expect(resolveAuthStep({ introDone: true, user: { publicKey: null }, unlocked: true })).toBe(
      'passphrase-setup',
    );
  });

  describe('painel admin', () => {
    const admin = { introDone: true, requireAdmin: true, unlocked: false } as const;

    it('admin entra sem E2EE', () => {
      expect(resolveAuthStep({ ...admin, user: { role: 'admin' } })).toBe('ready');
    });

    it('quem não é admin fica restrito', () => {
      expect(resolveAuthStep({ ...admin, user: { role: 'user' } })).toBe('forbidden');
      expect(resolveAuthStep({ ...admin, user: {} })).toBe('forbidden');
    });

    it('sem sessão pede login', () => {
      expect(resolveAuthStep({ ...admin, user: null })).toBe('sign-in');
    });
  });
});
