import { createHashRouter, Navigate } from 'react-router';
import {
  AccountScreen,
  KeySection,
  PreferencesSection,
  ProfileSection,
  SessionsSection,
} from '../features/account/index';
import { FriendsScreen } from '../features/friends/index';
import { CallRoute } from '../features/media-call/index';
import { ChatScreen, NewRoomScreen, RoomsHome, RoomsScreen } from '../features/rooms/index';
import { Shell } from './shell';

/**
 * Rotas por hash (`#/amigos`): o app abre por `file://`, onde o roteador de histórico não serve.
 * O destino inicial é amigos; as conversas ficam em `#/salas/:id`.
 */
export const router = createHashRouter([
  { path: '/chamada/:roomId', element: <CallRoute chat={<ChatScreen />} /> },
  {
    path: '/',
    Component: Shell,
    children: [
      { index: true, element: <Navigate to="/amigos" replace /> },
      { path: 'amigos', Component: FriendsScreen },
      {
        path: 'salas',
        Component: RoomsScreen,
        children: [
          { index: true, Component: RoomsHome },
          { path: 'nova', Component: NewRoomScreen },
          { path: ':roomId', Component: ChatScreen },
        ],
      },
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
