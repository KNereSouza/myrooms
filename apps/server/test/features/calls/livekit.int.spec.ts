import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createLiveKitAdmin } from '../../../src/features/calls/livekit';
import { LIVEKIT_TEST } from '../../support/global-setup';
import { startTestLiveKit } from '../../support/test-livekit';

/** Adaptador do LiveKit contra o LiveKit real: criar é idempotente e encerrar tolera sala ausente. */
const lk = startTestLiveKit();
const admin = createLiveKitAdmin({
  url: lk.url,
  apiKey: LIVEKIT_TEST.apiKey,
  apiSecret: LIVEKIT_TEST.apiSecret,
});

describe('createLiveKitAdmin', () => {
  it('ensureRoom cria uma vez e endRoom a derruba', async () => {
    const name = randomUUID();

    await admin.ensureRoom(name);
    await admin.ensureRoom(name);
    expect(await lk.admin.listRooms([name])).toHaveLength(1);
    await admin.endRoom(name);

    expect(await lk.admin.listRooms([name])).toHaveLength(0);
  });

  it('endRoom de uma sala que não existe conta como encerrada (sem erro)', async () => {
    await expect(admin.endRoom(randomUUID())).resolves.toBeUndefined();
  });

  it('endRoom com o LiveKit fora do ar lança (quem chama tenta de novo)', async () => {
    const down = createLiveKitAdmin({
      url: 'ws://127.0.0.1:1',
      apiKey: LIVEKIT_TEST.apiKey,
      apiSecret: LIVEKIT_TEST.apiSecret,
    });

    await expect(down.endRoom(randomUUID())).rejects.toThrow();
  });
});
