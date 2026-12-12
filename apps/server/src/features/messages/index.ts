/**
 * Feature `messages`: envio e histórico de mensagens cifradas (spec `salas-chat.md`).
 * Contrato público: tudo o que outras partes do app precisarem sai SOMENTE por aqui.
 */
export {
  type AttachmentChecks,
  createMessagesService,
  type MessagesService,
  type MessagesServiceDeps,
  type RoomAccess,
} from './messages-service';
export { drizzleMessagesStore, type MessagesStore } from './messages-store';
export { type MessagesRoutesOptions, messagesRoutes } from './routes';
