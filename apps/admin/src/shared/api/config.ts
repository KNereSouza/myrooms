/** URL da API. Sem `VITE_API_URL` no .env, usa o server local padrão. */
export const API_URL: string = import.meta.env.VITE_API_URL || 'http://localhost:3000';
