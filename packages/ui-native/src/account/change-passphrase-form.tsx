import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../button/button';
import { spacing } from '../foundations/theme';
import { Input } from '../input/input';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';

export interface ChangePassphraseFormProps {
  /** Valida a frase nova e a confirmação (use `validatePassphrasePair` do crypto-core). `null` = válido. */
  validate: (passphrase: string, confirmation: string) => string | null;
  /** Troca de fato. `null` = deu certo; texto = mensagem de erro. */
  onSubmit: (current: string, next: string) => Promise<string | null>;
  /** Mínimo de caracteres, só para a dica. */
  minLength: number;
}

type Status = { kind: 'idle' | 'pending' | 'done' } | { kind: 'error'; message: string };

/** Trocar a frase-senha: atual, nova e confirmação. A chave privada não muda; só o cofre é recifrado. */
export function ChangePassphraseForm({ validate, onSubmit, minLength }: ChangePassphraseFormProps) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const pending = status.kind === 'pending';

  const submit = async () => {
    const invalid = validate(next, confirmation);
    setFieldError(invalid);
    if (invalid) {
      return;
    }
    setStatus({ kind: 'pending' });
    const failure = await onSubmit(current, next);
    if (failure) {
      setStatus({ kind: 'error', message: failure });
      return;
    }
    setCurrent('');
    setNext('');
    setConfirmation('');
    setStatus({ kind: 'done' });
  };

  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setFieldError(null);
    setStatus({ kind: 'idle' });
  };

  return (
    <View style={{ gap: spacing[4] }}>
      <Input
        label="frase-senha atual"
        secureTextEntry
        revealable
        autoCapitalize="none"
        autoCorrect={false}
        editable={!pending}
        value={current}
        onChangeText={edit(setCurrent)}
      />
      <Input
        label="frase-senha nova"
        secureTextEntry
        revealable
        autoCapitalize="none"
        autoCorrect={false}
        editable={!pending}
        value={next}
        onChangeText={edit(setNext)}
        hint={`${minLength}+ caracteres. suas conversas continuam abertas.`}
      />
      <Input
        label="confirmar a nova"
        secureTextEntry
        revealable
        autoCapitalize="none"
        autoCorrect={false}
        editable={!pending}
        value={confirmation}
        onChangeText={edit(setConfirmation)}
        error={fieldError}
      />
      {pending ? (
        <Loading label="trocando a frase-senha" />
      ) : (
        <View style={{ flexDirection: 'row' }}>
          <Button
            label="trocar frase-senha"
            disabled={current === ''}
            onPress={() => void submit()}
          />
        </View>
      )}
      {status.kind === 'error' ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {status.message}
        </TerminalLine>
      ) : null}
      {status.kind === 'done' ? (
        <TerminalLine tone="ok">
          frase-senha trocada. use a nova da próxima vez que desbloquear.
        </TerminalLine>
      ) : null}
    </View>
  );
}
