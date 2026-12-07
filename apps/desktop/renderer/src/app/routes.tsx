import { createHashRouter, Navigate } from 'react-router';
import {
  AccountScreen,
  KeySection,
  PreferencesSection,
  ProfileSection,
  SessionsSection,
} from '../features/account/index';
import { FriendsScreen } from '../features/friends/index';
import { RoomsScreen } from '../features/rooms/index';
import { Shell } from './shell';

/**
 * Rotas por hash (`#/amigos`): o app abre por `file://`, onde o roteador de histórico não serve.
 * Sem salas, o destino inicial é amigos (`initialDestination` do client-core, ainda sem salas).
 */
export const router = createHashRouter([
  {
    path: '/',
    Component: Shell,
    children: [
      { index: true, element: <Navigate to="/amigos" replace /> },
      { path: 'amigos', Component: FriendsScreen },
      { path: 'salas', Component: RoomsScreen },
      {
        path: 'conta',
        Component: AccountScreen,
        children: [
          { index: true, element: <Navigate to="perfil" replace /> },
          { path: 'perfil', Component: ProfileSection },
          { path: 'sessoes', Component: SessionsSection },
          { path: 'chave', Component: KeySection },
          { path: 'preferencias', Component: PreferencesSection },
        ],
      },
      { path: '*', element: <Navigate to="/amigos" replace /> },
    ],
  },
]);
