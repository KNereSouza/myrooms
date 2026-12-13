/**
 * Feature `calls`: token de entrada, estado e encerramento das chamadas (spec `chamadas.md`).
 * Contrato público: tudo o que outras partes do app precisarem sai SOMENTE por aqui.
 */
export {
  type CallsLiveKit,
  type CallsService,
  type CallsServiceDeps,
  createCallsService,
} from './calls-service';
export { createLiveKitAdmin } from './livekit';
export { type CallsRoutesOptions, callsRoutes } from './routes';
