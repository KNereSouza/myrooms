import { RoomServiceClient } from 'livekit-server-sdk';
import { inject } from 'vitest';
import { LIVEKIT_TEST } from './global-setup';

/**
 * LiveKit **real** (SFU no testcontainers, compartilhado pela suíte). Devolve o endereço, um cliente
 * de administração para conferir salas por fora do app e o `validate`, que pergunta ao LiveKit se um
 * token vale para entrar (a mesma checagem que ele faz ao abrir a conexão de sinalização).
 */
export function startTestLiveKit() {
  const url = inject('livekitUrl');
  const http = url.replace(/^ws/, 'http');
  const admin = new RoomServiceClient(http, LIVEKIT_TEST.apiKey, LIVEKIT_TEST.apiSecret);

  /** 200 = o LiveKit aceita o token; 401 = recusa (assinatura ou validade inválidas). */
  const validate = async (token: string): Promise<number> =>
    (await fetch(`${http}/rtc/validate?access_token=${encodeURIComponent(token)}`)).status;

  return { url, http, admin, validate };
}

/** Variáveis de ambiente que apontam o app de teste para este LiveKit. */
export const livekitEnv = (url: string): Record<string, string> => ({
  LIVEKIT_URL: url,
  LIVEKIT_API_KEY: LIVEKIT_TEST.apiKey,
  LIVEKIT_API_SECRET: LIVEKIT_TEST.apiSecret,
});

export type TestLiveKit = ReturnType<typeof startTestLiveKit>;
