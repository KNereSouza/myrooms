import { NATIVE_WS_ORIGIN } from '@myrooms/shared-types';
import { describe, expect, it } from 'vitest';
import { nativeSocketHeaders } from '../../src/realtime/native-socket';

describe('nativeSocketHeaders', () => {
  it('leva o cookie da sessão no handshake', () => {
    expect(nativeSocketHeaders('a=b').cookie).toBe('a=b');
  });

  it('declara a origem do app: sem isso o React Native envia a URL do server como Origin', () => {
    expect(nativeSocketHeaders('a=b').origin).toBe(NATIVE_WS_ORIGIN);
  });
});
