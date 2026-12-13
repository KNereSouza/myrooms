import { describe, expect, it } from 'vitest';
import { badgeLabel, destinationsFor, initialDestination } from '../src/navigation';

describe('destinationsFor', () => {
  it('29. desktop: amigos, salas, conta (nessa ordem)', () => {
    expect(destinationsFor('desktop')).toEqual(['amigos', 'salas', 'conta']);
  });

  it('29b. mobile: salas, amigos, conta (nessa ordem)', () => {
    expect(destinationsFor('mobile')).toEqual(['salas', 'amigos', 'conta']);
  });
});

describe('initialDestination', () => {
  it('30. sem salas, abre em amigos; com salas, em salas', () => {
    expect(initialDestination({ roomCount: 0 })).toBe('amigos');
    expect(initialDestination({ roomCount: 1 })).toBe('salas');
    expect(initialDestination({ roomCount: 40 })).toBe('salas');
  });
});

describe('badgeLabel', () => {
  it('31. zero (ou menos) não mostra nada', () => {
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(-3)).toBeNull();
  });

  it('31b. de 1 a 99 mostra o número', () => {
    expect(badgeLabel(1)).toBe('1');
    expect(badgeLabel(99)).toBe('99');
  });

  it('31c. 100 ou mais mostra 99+', () => {
    expect(badgeLabel(100)).toBe('99+');
    expect(badgeLabel(5000)).toBe('99+');
  });

  it('31d. número inválido não mostra nada', () => {
    expect(badgeLabel(Number.NaN)).toBeNull();
    expect(badgeLabel(1.5)).toBeNull();
  });
});
