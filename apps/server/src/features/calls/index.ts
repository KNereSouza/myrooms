/**
 * Feature `calls`: token de entrada, estado e encerramento das chamadas (spec `chamadas.md`).
 * Contrato público: tudo o que outras partes do app precisarem sai SOMENTE por aqui.
 */
export { type CallEnder, createCallEnder } from './call-ender';
export { type CallEvents, createCallEvents } from './call-events';
export {
  type CallsLiveKit,
  type CallsService,
  type CallsServiceDeps,
  createCallsService,
} from './calls-service';
export { type CallState, createCallState } from './calls-state';
export { createLiveKitAdmin } from './livekit';
export { type CallsRoutesOptions, callsRoutes } from './routes';
export { type CallWebhookRoutesOptions, callWebhookRoutes } from './webhook-routes';
