import { roomListSchema } from '@myrooms/shared-types';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';

/** Spec `salas-chat.md`, linhas 52 a 55: marcador de leitura e contagem de não lidas. */
let t: TestApp;
let kit: ReturnType<typeof roomsKit>;

beforeAll(async () => {
  t = await startTestApp();
  kit = roomsKit(t);
});
afterAll(() => t.close());

const markRead = (as: KitPerson, roomId: string) =>
  t.app.inject({ method: 'PUT', url: `/api/rooms/${roomId}/read`, headers: as.headers });
const unread = async (as: KitPerson, roomId: string) => {
  const res = await t.app.inject({ method: 'GET', url: '/api/rooms', headers: as.headers });
  return roomListSchema.parse(res.json()).find((r) => r.id === roomId)?.unreadCount;
};
const say = (roomId: string, senderId: string, count: number) =>
  t.db.insert(schema.messages).values(
    Array.from({ length: count }, () => ({
      roomId,
      senderId,
      keyVersion: 1,
      ciphertext: 'AAAA',
      iv: 'AAAAAAAAAAAAAAAA',
    })),
  );

async function setup() {
  const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
  const room = await kit.group(ana, [bia]);
  return { ana, bia, room };
}

describe('leitura', () => {
  it('53. as mensagens de outras pessoas contam; as próprias não', async () => {
    const { ana, bia, room } = await setup();
    await say(room.id, bia.id, 3);
    await say(room.id, ana.id, 1);

    expect(await unread(ana, room.id)).toBe(3);
    expect(await unread(bia, room.id)).toBe(1);
  });

  it('52. marcar como lida zera só a contagem de quem leu', async () => {
    const { ana, bia, room } = await setup();
    await say(room.id, bia.id, 3);
    await say(room.id, ana.id, 2);

    const res = await markRead(ana, room.id);

    expect(res.statusCode).toBe(204);
    expect(await unread(ana, room.id)).toBe(0);
    expect(await unread(bia, room.id)).toBe(2);
  });

  it('o que chega depois de ler volta a contar', async () => {
    const { ana, bia, room } = await setup();
    await say(room.id, bia.id, 2);
    await markRead(ana, room.id);
    await new Promise((r) => setTimeout(r, 5));

    await say(room.id, bia.id, 1);

    expect(await unread(ana, room.id)).toBe(1);
  });

  it('54. mais de 99 não lidas aparecem como 99', async () => {
    const { ana, bia, room } = await setup();
    await say(room.id, bia.id, 120);

    expect(await unread(ana, room.id)).toBe(99);
  });

  it('55. quem não é membro, sala inexistente e id inválido: 404 NOT_FOUND; sem sessão: 401', async () => {
    const { room } = await setup();
    const caio = await kit.person('caio');

    for (const id of [room.id, '3b241101-e2bb-4255-8caf-4136c566a962', 'x']) {
      const res = await markRead(caio, id);
      expect(res.statusCode).toBe(404);
      expect(res.json()).toMatchObject({ error: { code: 'NOT_FOUND' } });
    }
    expect(
      (await t.app.inject({ method: 'PUT', url: `/api/rooms/${room.id}/read` })).statusCode,
    ).toBe(401);
  });
});
