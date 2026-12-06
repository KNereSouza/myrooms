import { type DestinationStream, pino } from 'pino';
import type { Env } from './env';

/** Campos que nunca podem aparecer num log: conteúdo cifrado, senhas e o cofre E2EE. */
const SECRET_FIELDS = ['ciphertext', 'password', 'encryptedPrivateKey', 'keySalt'] as const;

/** O `*` do pino cobre um nível só, então listamos até dois níveis de aninhamento (`body.user.x`). */
const SECRET_PATHS = SECRET_FIELDS.flatMap((field) => [`*.${field}`, `*.*.${field}`]);

/** Logger pino com redação de segredos e ciphertext; legível (pino-pretty) só em dev. */
/** `destination` só existe para testes (capturar a saída); em produção vai para o stdout. */
export function createLogger(
  env: Pick<Env, 'LOG_LEVEL' | 'NODE_ENV'>,
  destination?: DestinationStream,
) {
  return pino(
    {
      level: env.LOG_LEVEL,
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', ...SECRET_PATHS],
        censor: '[redacted]',
      },
      ...(env.NODE_ENV === 'development' && !destination
        ? { transport: { target: 'pino-pretty', options: { colorize: true } } }
        : {}),
    },
    destination,
  );
}

export type Logger = ReturnType<typeof createLogger>;
