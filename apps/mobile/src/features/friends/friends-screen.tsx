import { friendsView } from '@myrooms/shared-types';
import { FriendsPanel } from '@myrooms/ui-native';
import { useStore } from 'zustand';
import { Screen } from '../../app/screen';
import { useServices } from '../../shared/services/index';

/**
 * Amigos, ligados à store do shell. A conexão em tempo real, a presença própria e o aviso de "sem
 * conexão" moram no shell; aqui só a lista e os pedidos.
 */
export function FriendsScreen({ onChat }: { onChat: (roomId: string) => void }) {
  const { friends: store, chat } = useServices();
  const state = useStore(store);
  const { list } = state.friends;
  const row = (r: (typeof list.incoming)[number]) => ({ id: r.id, name: r.user.name });

  /** Abre a DM com a pessoa (cria na primeira vez; a existente é reaberta). */
  const startChat = async (id: string) => {
    const friend = list.friends.find((f) => f.id === id);
    if (!friend) {
      return 'essa amizade não existe mais.';
    }
    const result = await chat.getState().createRoom({ type: 'dm', members: [friend.user] });
    if ('error' in result) {
      return result.error;
    }
    onChat(result.roomId);
    return null;
  };

  return (
    <Screen>
      <FriendsPanel
        loaded={state.loaded}
        error={state.error}
        friends={friendsView(state.friends).map((f) => ({ ...row(f), presence: f.presence }))}
        incoming={list.incoming.map(row)}
        outgoing={list.outgoing.map(row)}
        blocked={list.blocked.map(row)}
        onRequest={state.request}
        onAccept={(id) => state.respond(id, 'accept')}
        onReject={(id) => state.respond(id, 'reject')}
        onBlock={(id) => state.respond(id, 'block')}
        onRemove={state.remove}
        onChat={startChat}
      />
    </Screen>
  );
}
