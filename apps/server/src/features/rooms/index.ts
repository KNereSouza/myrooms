/**
 * Feature `rooms`: DMs e grupos com a RoomKey selada por membro e por versão (spec `salas-chat.md`).
 * Contrato público: tudo o que outras partes do app precisarem sai SOMENTE por aqui.
 */
export { createRoomsService, type RoomsService } from './rooms-service';
export { drizzleRoomsStore, type RoomsStore } from './rooms-store';
export { type RoomsRoutesOptions, roomsRoutes } from './routes';
