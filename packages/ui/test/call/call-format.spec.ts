import { describe, expect, it } from 'vitest';
import { splitFeatured } from '../../src/call/call-format';

/** Spec `chamadas.md`, item 53: a grade para 1, 2, 3 a 4 e 5 ou mais pessoas. */
describe('splitFeatured', () => {
  const people = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  it('53. a tela compartilhada sai da grade e vai para o destaque', () => {
    expect(splitFeatured(people, 'b')).toEqual({
      featured: { id: 'b' },
      rest: [{ id: 'a' }, { id: 'c' }],
    });
  });

  it('sem tela compartilhada (ou id que não está na lista): tudo na grade', () => {
    expect(splitFeatured(people, undefined)).toEqual({ featured: null, rest: people });
    expect(splitFeatured(people, 'zzz')).toEqual({ featured: null, rest: people });
  });
});
