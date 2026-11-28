import { inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import { API_URL } from './config';

export const authClient = createAuthClient({
  baseURL: API_URL,
  basePath: '/api/auth',
  plugins: [
    // Espelha `user.additionalFields` do server (publicKey é retornada; o resto não).
    inferAdditionalFields({ user: { publicKey: { type: 'string', required: false } } }),
  ],
});
