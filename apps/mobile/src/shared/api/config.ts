/** URL da API. No emulador Android, `localhost` chega ao Mac via `adb reverse` (o `pnpm app android` configura). */
export const API_URL: string = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';
