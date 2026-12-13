import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { schema } from '../../../src/shared/db/index';
import { type KitPerson, roomsKit } from '../../support/rooms-kit';
import { startTestApp, type TestApp } from '../../support/test-app';
import { openSocket, type TestSocket } from '../../support/ws-client';

/** Spec `salas-chat.md`, linhas 49 a 51: aviso de "digitando", só entre membros e com limite. */
let t: TestApp;
let base: string;
let kit: ReturnType<typeof roomsKit>;

beforeAll(async () => {
  t = await startTestApp();
  base = await t.listen();
  kit = roomsKit(t);
});
afterAll(() => t.close());

const sockets: TestSocket[] = [];
afterAll(() => Promise.all(sockets.map((s) => s.close())));
async function connect(p: KitPerson) {
  const socket = await openSocket(base, p.headers);
  sockets.push(socket);
  return socket;
}
const typings = (s: TestSocket) => s.events.filter((e) => e.type === 'typing');

async function setup() {
  const [ana, bia] = [await kit.person('ana'), await kit.person('bia')];
  const room = await kit.group(ana, [bia]);
  return { ana, bia, room };
}

describe('digitando', () => {
  it('49. quem digita avisa os outros membros; quem digita não recebe; nada é gravado', async () => {
    const { ana, bia, room } = await setup();
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];

    anaWs.send({ type: 'typing', roomId: room.id });
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    expect(typings(biaWs)).toEqual([{ type: 'typing', roomId: room.id, userId: ana.id }]);
    expect(typings(anaWs)).toEqual([]);
    expect(await t.db.select().from(schema.messages)).toEqual([]);
  });

  it.each([
    ['quem não é membro', (room: string) => room],
    ['sala que não existe', () => randomUUID()],
  ])('50. %s: silêncio, sem erro e sem entrega', async (_n, pick) => {
    const { bia, room } = await setup();
    const caio = await kit.person('caio');
    const [caioWs, biaWs] = [await connect(caio), await connect(bia)];

    caioWs.send({ type: 'typing', roomId: pick(room.id) });
    await Promise.all([caioWs.settle(), biaWs.settle()]);

    expect(typings(biaWs)).toEqual([]);
    expect(caioWs.events).toEqual([]);
  });

  it('51. dez avisos em 1 s: só o primeiro é entregue', async () => {
    const { ana, bia, room } = await setup();
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];

    for (let i = 0; i < 10; i++) {
      anaWs.send({ type: 'typing', roomId: room.id });
    }
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    expect(typings(biaWs)).toHaveLength(1);
  });

  it('o limite é por pessoa e por sala: outra sala e outra pessoa avisam normalmente', async () => {
    const { ana, bia, room } = await setup();
    const other = await kit.group(ana, [bia], 'outra');
    const [anaWs, biaWs] = [await connect(ana), await connect(bia)];

    anaWs.send({ type: 'typing', roomId: room.id });
    anaWs.send({ type: 'typing', roomId: other.id });
    biaWs.send({ type: 'typing', roomId: room.id });
    await Promise.all([anaWs.settle(), biaWs.settle()]);

    expect(typings(biaWs)).toHaveLength(2);
    expect(typings(anaWs)).toHaveLength(1);
  });
});
