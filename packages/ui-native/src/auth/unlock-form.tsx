import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../button/button';
import { spacing } from '../foundations/theme';
import { Input } from '../input/input';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { Title } from './auth-parts';

export interface UnlockFormProps {
  /** Recebe a frase-senha digitada; o app abre o cofre (`unlockIdentity`). */
  onSubmit: (passphrase: string) => void;
  onSignOut: () => void;
  pending?: boolean | undefined;
  /** Ex.: `frase-senha incorreta.` */
  error?: string | null | undefined;
}

/** Desbloqueio: cofre no servidor, chave privada ausente neste aparelho (novo ou app reaberto). */
export function UnlockForm({ onSubmit, onSignOut, pending = false, error }: UnlockFormProps) {
  const [passphrase, setPassphrase] = useState('');
  const submit = () => {
    if (passphrase.length > 0) {
      onSubmit(passphrase);
    }
  };
  return (
    <>
      <Title title="desbloquear" line="cofre trancado: digite sua frase-senha" lineTone="fg" />
      <TerminalLine>a frase-senha abre suas chaves neste aparelho. ela não é enviada.</TerminalLine>
      <Input
        label="frase-senha"
        secureTextEntry
        autoComplete="current-password"
        textContentType="password"
        editable={!pending}
        value={passphrase}
        onChangeText={setPassphrase}
        onSubmitEditing={submit}
        error={error}
      />
      {pending ? (
        <Loading label="abrindo cofre" />
      ) : (
        <Button label="desbloquear" onPress={submit} disabled={passphrase.length === 0} />
      )}
      <View style={{ gap: spacing[3] }}>
        <TerminalLine>esqueceu? sem a frase-senha o cofre não abre, nem por nós.</TerminalLine>
        <View style={{ flexDirection: 'row' }}>
          <Button variant="link" label="sair" onPress={onSignOut} disabled={pending} />
        </View>
      </View>
    </>
  );
}
