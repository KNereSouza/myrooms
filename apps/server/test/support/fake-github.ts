import { vi } from 'vitest';

export interface FakeGithubProfile {
  id: number;
  email: string;
  name: string;
  /** E-mail verificado no GitHub. Padrão: `true`. */
  verified?: boolean;
}

function urlOf(input: RequestInfo | URL): string {
  if (typeof input === 'string') {
    return input;
  }
  return input instanceof URL ? input.href : input.url;
}

/**
 * GitHub falso para o fluxo OAuth de redirect: simula **só** as três chamadas de rede do provedor
 * (troca do código, perfil e e-mails) pelo `fetch` global; todo o resto passa para o `fetch` real.
 * Chame `restore()` no `afterAll`.
 */
export function fakeGithub() {
  let profile: FakeGithubProfile = { id: 1, email: 'sem-perfil@example.com', name: 'Sem Perfil' };
  const realFetch = globalThis.fetch;

  vi.stubGlobal('fetch', (input: RequestInfo | URL, init?: RequestInit) => {
    const url = urlOf(input);
    if (url === 'https://github.com/login/oauth/access_token') {
      return Promise.resolve(
        Response.json({
          // Nomes do protocolo OAuth (snake_case, não nossos).
          ...Object.fromEntries([
            ['access_token', 'gho_fake'],
            ['token_type', 'bearer'],
            ['scope', 'read:user,user:email'],
          ]),
        }),
      );
    }
    if (url === 'https://api.github.com/user') {
      return Promise.resolve(
        Response.json({
          id: profile.id,
          login: profile.name.toLowerCase(),
          name: profile.name,
          email: null,
          ...Object.fromEntries([['avatar_url', null]]),
        }),
      );
    }
    if (url === 'https://api.github.com/user/emails') {
      return Promise.resolve(
        Response.json([
          { email: profile.email, primary: true, verified: profile.verified ?? true },
        ]),
      );
    }
    return realFetch(input, init);
  });

  return {
    /** Define quem o GitHub diz que está logando. */
    as(next: FakeGithubProfile) {
      profile = next;
    },
    restore() {
      vi.unstubAllGlobals();
    },
  };
}
