import { applyThemePreference, readThemePreference } from '@myrooms/ui';
import { useEffect } from 'react';
import { RouterProvider } from 'react-router';
import { AppServicesProvider } from './app/app-services-provider';
import { router } from './app/routes';
import { AuthGate } from './features/auth/index';

/** Raiz do renderer: porta de entrada (intro + SSO + frase-senha) e depois o shell com as rotas. */
export function App() {
  // O tema salvo vale desde a primeira tela (login incluído), não só quando se abre Preferências.
  useEffect(() => {
    applyThemePreference(readThemePreference(window.localStorage), document.documentElement);
  }, []);

  return (
    <AuthGate>
      <AppServicesProvider>
        <RouterProvider router={router} />
      </AppServicesProvider>
    </AuthGate>
  );
}
