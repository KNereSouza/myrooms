import { describe, expect, it } from 'vitest';
import {
  DESKTOP_RETURN_PATH,
  DESKTOP_RETURN_SCRIPT,
  renderDesktopReturnPage,
  withDesktopReturn,
} from '../../../src/features/auth/desktop-sign-in';

const BASE = 'http://localhost:3000';

/** Query do plugin Electron: o nome `client_id` (snake_case) é do protocolo, não nosso. */
const query = (clientId: string, extra: Record<string, string> = {}) =>
  Object.fromEntries([['client_id', clientId], ...Object.entries(extra)]);

describe('withDesktopReturn', () => {
  it('logins do desktop voltam para a página de retorno (sucesso e erro)', () => {
    const body = withDesktopReturn(
      '/sign-in/social',
      query('electron', { state: 's', codeChallenge: 'c' }),
      { provider: 'github' },
      BASE,
    );
    expect(body).toEqual({
      provider: 'github',
      callbackURL: `${BASE}${DESKTOP_RETURN_PATH}`,
      errorCallbackURL: `${BASE}${DESKTOP_RETURN_PATH}`,
    });
  });

  it('sobrescreve um callbackURL vindo da requisição (destino fixo)', () => {
    const body = withDesktopReturn(
      '/sign-in/social',
      query('electron'),
      { provider: 'google', callbackURL: 'https://evil.example' },
      BASE,
    );
    expect(body?.callbackURL).toBe(`${BASE}${DESKTOP_RETURN_PATH}`);
  });

  it('não mexe em logins web/mobile nem em outras rotas', () => {
    expect(withDesktopReturn('/sign-in/social', {}, { provider: 'github' }, BASE)).toBeNull();
    expect(
      withDesktopReturn('/sign-in/social', query('outro'), { provider: 'github' }, BASE),
    ).toBeNull();
    expect(withDesktopReturn('/get-session', query('electron'), {}, BASE)).toBeNull();
    expect(withDesktopReturn('/sign-in/social', query('electron'), null, BASE)).toBeNull();
  });
});

describe('página de retorno do desktop', () => {
  it('sucesso: carrega o script, que abre o app pelo scheme', () => {
    const html = renderDesktopReturnPage(null);
    expect(html).toContain('<script src="/auth/desktop.js"></script>');
    expect(html).toContain('data-scheme="dev.myrooms.desktop"');
    expect(DESKTOP_RETURN_SCRIPT).toContain("'better-auth.electron='");
    expect(DESKTOP_RETURN_SCRIPT).toContain("'://auth/callback#token='");
  });

  it('erro: mostra a mensagem dos apps, sem script', () => {
    const html = renderDesktopReturnPage('unable_to_create_user');
    expect(html).toContain('este e-mail não foi convidado');
    expect(html).not.toContain('<script');
  });

  it('escapa o código de erro (sem injeção de HTML)', () => {
    const html = renderDesktopReturnPage('<img src=x onerror=alert(1)>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&#60;img');
  });
});
