import { expoClient } from '@better-auth/expo/client';
import { inferAdditionalFields } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/react';
import * as SecureStore from 'expo-secure-store';
import { API_URL } from './config';

export const authClient = createAuthClient({
  baseURL: API_URL,
  basePath: '/api/auth',
  plugins: [
    expoClient({
      scheme: 'myrooms',
      storagePrefix: 'myrooms',
      storage: SecureStore,
    }),
    // Espelha `user.additionalFields` do server (publicKey é retornada; o resto não).
    inferAdditionalFields({ user: { publicKey: { type: 'string', required: false } } }),
  ],
});
