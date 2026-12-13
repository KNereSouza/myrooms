import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button } from '../button/button';
import { MonoText } from '../foundations/mono-text';
import { spacing, usePalette } from '../foundations/theme';
import { Input } from '../input/input';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface PersonOption {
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

/** Um amigo como alternância `/Bia`: selecionado = borda e texto `fg` e `selected` para o leitor de tela. */
function Pick({
  person,
  on,
  onToggle,
}: {
  person: PersonOption;
  on: boolean;
  onToggle: () => void;
}) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      accessibilityLabel={person.name}
      onPress={onToggle}
      style={{
        borderWidth: 1,
        borderColor: on ? palette.fg : palette.border,
        paddingVertical: spacing[2],
        paddingHorizontal: spacing[3],
        minHeight: 40,
        justifyContent: 'center',
      }}
    >
      <MonoText size="xs" tone={on ? 'fg' : 'muted'}>{`/${person.name}`}</MonoText>
    </Pressable>
  );
}

/** Nova sala em grupo (mobile): um nome e os amigos que entram. A chave da sala nasce no aparelho. */
export function NewRoomForm({ friends, onCreate, onCancel }: NewRoomFormProps) {
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canCreate = name.trim() !== '' && picked.length > 0 && !busy;

  const submit = async () => {
    if (!canCreate) {
      return;
    }
    setBusy(true);
    const failure = await onCreate(name.trim(), picked);
    setBusy(false);
    setError(failure);
  };

  return (
    <View style={{ gap: spacing[4] }}>
      <Input
        label="nome da sala"
        autoCorrect={false}
        maxLength={100}
        value={name}
        onChangeText={(value) => {
          setName(value);
          setError(null);
        }}
      />
      <View style={{ gap: spacing[2] }}>
        <MonoText size="xs" tone="muted">
          quem entra
        </MonoText>
        {friends.length === 0 ? (
          <TerminalLine>você ainda não tem amigos para convidar.</TerminalLine>
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] }}>
            {friends.map((f) => (
              <Pick
                key={f.id}
                person={f}
                on={picked.includes(f.id)}
                onToggle={() =>
                  setPicked((c) => (c.includes(f.id) ? c.filter((p) => p !== f.id) : [...c, f.id]))
                }
              />
            ))}
          </View>
        )}
      </View>
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
        <Button label="criar sala" disabled={!canCreate} onPress={() => void submit()} />
        {onCancel ? <Button variant="link" label="cancelar" onPress={onCancel} /> : null}
      </View>
    </View>
  );
}
