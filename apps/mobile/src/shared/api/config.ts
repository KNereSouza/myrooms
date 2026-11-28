/** URL da API. No emulador Android, o host é http://10.0.2.2:3000 (o `pnpm app android` define). */
export const API_URL: string = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3000';
