import { describe, expect, it } from 'vitest';
import {
  isAllowedNavigation,
  isAllowedPermission,
  isAppUrl,
  isSafeExternalUrl,
  type PolicyContext,
} from '../../../main/security/security-policy';

const dev: PolicyContext = {
  devRendererUrl: 'http://localhost:5173/',
  apiUrl: 'http://localhost:3000',
};
const packaged: PolicyContext = { apiUrl: 'https://api.myrooms.dev' };

describe('security-policy', () => {
  it('reconhece o renderer em dev e empacotado', () => {
    expect(isAppUrl('http://localhost:5173/?x=1', dev)).toBe(true);
    expect(
      isAppUrl(
        'file:///Applications/myrooms.app/Contents/Resources/app.asar/out/renderer/index.html',
        packaged,
      ),
    ).toBe(true);
    expect(isAppUrl('file:///etc/passwd', packaged)).toBe(false);
    expect(isAppUrl('http://localhost:5173/', packaged)).toBe(false);
  });

  it('só navega para o app, a API e o OAuth', () => {
    expect(isAllowedNavigation('http://localhost:3000/api/auth/callback/github', dev)).toBe(true);
    expect(isAllowedNavigation('https://github.com/login/oauth/authorize', dev)).toBe(true);
    expect(isAllowedNavigation('https://evil.example', dev)).toBe(false);
    expect(isAllowedNavigation('javascript:alert(1)', dev)).toBe(false);
  });

  it('openExternal só para http(s)', () => {
    expect(isSafeExternalUrl('https://myrooms.dev')).toBe(true);
    expect(isSafeExternalUrl('file:///Applications/Calculator.app')).toBe(false);
    expect(isSafeExternalUrl('smb://host/share')).toBe(false);
    expect(isSafeExternalUrl('não é url')).toBe(false);
  });

  it('permissões: só mídia/captura e só para o app', () => {
    expect(isAllowedPermission('media', 'http://localhost:5173/', dev)).toBe(true);
    expect(isAllowedPermission('geolocation', 'http://localhost:5173/', dev)).toBe(false);
    expect(isAllowedPermission('media', 'https://evil.example', dev)).toBe(false);
  });
});
