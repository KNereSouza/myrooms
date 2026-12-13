import { describe, expect, it } from 'vitest';
import { normalizeIp } from '../../../src/features/account/account-service';

describe('normalizeIp', () => {
  it.each([
    ['::ffff:203.0.113.7', '203.0.113.7'],
    ['::FFFF:203.0.113.7', '203.0.113.7'],
    ['203.0.113.7', '203.0.113.7'],
    ['2001:db8::1', '2001:db8::1'],
    ['::1', '::1'],
  ])('%s vira %s', (input, expected) => {
    expect(normalizeIp(input)).toBe(expected);
  });

  it.each([null, undefined, '', '   '])('%j vira null', (input) => {
    expect(normalizeIp(input)).toBeNull();
  });

  it('não mexe em IPv6 que apenas começa parecido', () => {
    expect(normalizeIp('::ffff:abcd:1234')).toBe('::ffff:abcd:1234');
  });
});
