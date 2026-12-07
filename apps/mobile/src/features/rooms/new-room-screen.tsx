import { NewRoomForm, ScreenHeader } from '@myrooms/ui-native';
import { useMemo } from 'react';
import { useStore } from 'zustand';
import { Screen } from '../../app/screen';
import { useServices } from '../../shared/services/index';

/** Nova sala em grupo: nome e amigos. A chave da sala nasce neste aparelho. */
export function NewRoomScreen({
  onCreated,
  onCancel,
}: {
  onCreated: (roomId: string) => void;
  onCancel: () => void;
}) {
  const { chat, friends } = useServices();
  // O seletor devolve a lista estável do store; mapear dentro dele criaria um array novo a cada
  // render e o zustand entraria em loop.
  const list = useStore(friends, (s) => s.friends.list.friends);
  const people = useMemo(() => list.map((f) => f.user), [list]);
  const create = async (name: string, ids: string[]) => {
    const members = people.filter((p) => ids.includes(p.id));
    const result = await chat.getState().createRoom({ type: 'group', name, members });
    if ('error' in result) {
      return result.error;
    }
    onCreated(result.roomId);
    return null;
  };
  return (
    <Screen>
      <ScreenHeader title="nova sala" onBack={onCancel} />
      <NewRoomForm friends={people.map((p) => ({ id: p.id, name: p.name }))} onCreate={create} />
    </Screen>
  );
}
