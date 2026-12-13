import { describe, expect, it } from 'vitest';
import { cx } from '../../src/lib/cx';

describe('cx', () => {
  it('junta classes e ignora valores falsy', () => {
    expect(cx('a', false, null, undefined, '', 'b')).toBe('a b');
  });
});
