import { describe, expect, it, vi } from 'vitest';
import { createRoomPurger } from '../../../src/features/storage/purge';

describe('createRoomPurger', () => {
  it('apaga tudo sob rooms/<id>/', async () => {
    const deletePrefix = vi.fn(() => Promise.resolve(3));
    const purge = createRoomPurger({ storage: { deletePrefix }, logger: { error: vi.fn() } });

    await purge('abc');

    expect(deletePrefix).toHaveBeenCalledWith('rooms/abc/');
  });

  it('se o bucket falha, não lança: registra o erro e diz que a varredura limpa depois', async () => {
    const error = vi.fn();
    const failure = new Error('bucket fora do ar');
    const purge = createRoomPurger({
      storage: { deletePrefix: () => Promise.reject(failure) },
      logger: { error },
    });

    await expect(purge('abc')).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledOnce();
    const [fields, message] = error.mock.calls[0] ?? [];
    expect(fields).toMatchObject({ roomId: 'abc', err: failure });
    expect(message).toMatch(/storage:sweep/);
  });
});
