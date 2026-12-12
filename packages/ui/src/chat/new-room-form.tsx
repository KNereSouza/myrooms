import { type FormEvent, useState } from 'react';
import { Button } from '../button/button';
import { Chip } from '../chip/chip';
import { Input } from '../input/input';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface PersonOption {
  /** Id da pessoa (usuário). */
  id: string;
  name: string;
}

export interface NewRoomFormProps {
  /** Amigos que podem entrar (só amigos aceitos entram em salas). */
  friends: PersonOption[];
  /** Devolve `null` se criou, ou o texto do erro. */
  onCreate: (name: string, memberIds: string[]) => Promise<string | null>;
  onCancel?: (() => void) | undefined;
}

/** Nova sala em grupo: um nome e os amigos que entram. A chave da sala é criada no aparelho. */
export function NewRoomForm({ friends, onCreate, onCancel }: NewRoomFormProps) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canCreate = name.trim() !== '' && picked.length > 0 && !busy;

  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((p) => p !== id) : [...current, id],
    );

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canCreate) {
      return;
    }
    setBusy(true);
    const failure = await onCreate(name.trim(), picked);
    setBusy(false);
    setError(failure);
  };

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => void submit(e)} noValidate>
      <Input
        label="nome da sala"
        autoComplete="off"
        maxLength={100}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError(null);
        }}
      />
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-xs lowercase text-muted">quem entra</legend>
        {friends.length === 0 ? (
          <TerminalLine>você ainda não tem amigos para convidar.</TerminalLine>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {friends.map((f) => (
              <Chip
                key={f.id}
                label={f.name}
                active={picked.includes(f.id)}
                onClick={() => toggle(f.id)}
              />
            ))}
          </div>
        )}
      </fieldset>
      {error ? (
        <TerminalLine tone="danger" role="alert">
          {error}
        </TerminalLine>
      ) : null}
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={!canCreate}>
          criar sala
        </Button>
        {onCancel ? (
          <Button variant="link" onClick={onCancel}>
            cancelar
          </Button>
        ) : null}
      </div>
    </form>
  );
}
