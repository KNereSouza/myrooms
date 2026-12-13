import { describe, expect, it } from 'vitest';
import { roomTitle, typingLabel } from '../../src/chat/room-title';

const members = [
  { id: 'me', name: 'Ana' },
  { id: 'u2', name: 'Bia' },
];

describe('roomTitle (linha 74)', () => {
  it('DM: o nome da outra pessoa', () => {
    expect(roomTitle({ type: 'dm', name: null, members }, 'me')).toBe('Bia');
    expect(roomTitle({ type: 'dm', name: null, members }, 'u2')).toBe('Ana');
  });

  it('grupo: o nome da sala', () => {
    expect(roomTitle({ type: 'group', name: 'casa', members }, 'me')).toBe('casa');
  });

  it.each([
    ['grupo sem nome', { type: 'group' as const, name: null, members }],
    ['grupo com nome em branco', { type: 'group' as const, name: '   ', members }],
    ['DM sem a outra pessoa', { type: 'dm' as const, name: null, members: [members[0]] }],
  ])('%s: "sem nome"', (_n, room) => {
    expect(roomTitle(room as never, 'me')).toBe('sem nome');
  });
});

describe('typingLabel (linha 70)', () => {
  it('ninguém digitando: nada', () => {
    expect(typingLabel([])).toBeNull();
  });
  it('uma, duas e várias pessoas', () => {
    expect(typingLabel(['Bia'])).toBe('Bia está digitando...');
    expect(typingLabel(['Bia', 'Caio'])).toBe('Bia e Caio estão digitando...');
    expect(typingLabel(['Bia', 'Caio', 'Edu'])).toBe('várias pessoas estão digitando...');
  });
});
