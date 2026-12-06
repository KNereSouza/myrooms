import {
  createIdentityBundle,
  generatePassphrase,
  PASSPHRASE_MIN_LENGTH,
  validatePassphrasePair,
} from '@myrooms/crypto-core';
import { keysErrorMessage } from '@myrooms/shared-types';
import { AuthLayout, PassphraseSetupForm } from '@myrooms/ui-native';
import * as Clipboard from 'expo-clipboard';
import { useState } from 'react';
import { UsersApiError, uploadKeys } from '../../shared/api/index';
import { useCryptoSession } from '../../shared/store/index';

/** A frase-senha é segredo: no Android, marcada como sensível (sem prévia no teclado/overlay). */
async function copyText(text: string): Promise<void> {
  await Clipboard.setStringAsync(text, { android: { isSensitive: true } });
}

/**
 * Passo 2 do registro: cria a frase-senha, gera a identidade E2EE e envia só o cofre. A força da
 * frase é a única regra que fica no cliente — ela nunca sai do aparelho (ADR 007).
 */
export function PassphraseSetupScreen({ onDone }: { onDone: () => void }) {
  const setPrivateKey = useCryptoSession((s) => s.setPrivateKey);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (passphrase: string) => {
    setPending(true);
    setError(null);
    try {
      const bundle = await createIdentityBundle(passphrase);
      await uploadKeys(bundle.upload);
      setPrivateKey(bundle.privateKey);
      onDone();
    } catch (e) {
      setError(keysErrorMessage(e instanceof UsersApiError ? e.status : null));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout>
      <PassphraseSetupForm
        validate={validatePassphrasePair}
        generate={generatePassphrase}
        copy={copyText}
        minLength={PASSPHRASE_MIN_LENGTH}
        onSubmit={(passphrase) => void submit(passphrase)}
        pending={pending}
        error={error}
      />
    </AuthLayout>
  );
}
