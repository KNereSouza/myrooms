import { Heading, NewRoomForm } from '@myrooms/ui';
import { useNavigate } from 'react-router';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';

/** Nova sala em grupo: nome e amigos. A chave da sala nasce neste aparelho. */
export function NewRoomScreen() {
  const { chat, friends } = useServices();
  const people = useStore(friends, (s) => s.friends.list.friends.map((f) => f.user));
  const navigate = useNavigate();

  const create = async (name: string, ids: string[]) => {
    const members = people.filter((p) => ids.includes(p.id));
    const result = await chat.getState().createRoom({ type: 'group', name, members });
    if ('error' in result) {
      return result.error;
    }
    void navigate(`/salas/${result.roomId}`);
    return null;
  };

  return (
    <section className="flex max-w-md flex-col gap-4" aria-label="nova sala">
      <Heading level={2}>nova sala</Heading>
      <NewRoomForm
        friends={people.map((p) => ({ id: p.id, name: p.name }))}
        onCreate={create}
        onCancel={() => void navigate('/salas')}
      />
    </section>
  );
}
