import { z } from 'zod';

/** Variáveis de ambiente do processo main, validadas uma vez no boot (coding-standards). */
const mainEnvSchema = z.object({
  /** URL do renderer em dev (injetada pelo electron-vite); ausente quando empacotado. */
  ELECTRON_RENDERER_URL: z.url().optional(),
  /** API do myrooms (origem do Better Auth). */
  VITE_API_URL: z.url().default('http://localhost:3000'),
});

const cleaned = Object.fromEntries(Object.entries(process.env).filter(([, v]) => v !== ''));

export const mainEnv = mainEnvSchema.parse(cleaned);
