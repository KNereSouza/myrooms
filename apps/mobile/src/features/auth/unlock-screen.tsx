import { unlockIdentity } from '@myrooms/crypto-core';
import { unlockErrorMessage } from '@myrooms/shared-types';
import { AuthLayout, UnlockForm } from '@myrooms/ui-native';
import { useState } from 'react';
import { fetchMe, UsersApiError } from '../../shared/api/index';
import { useCryptoSession } from '../../shared/store/index';

/**
 * Cofre no servidor, chave privada ausente neste aparelho (aparelho novo ou app reaberto): busca o
 * cofre e o abre localmente com a frase-senha. A chave fica só em memória.
 */
export function UnlockScreen({ onSignOut }: { onSignOut: () => void }) {
  const setPrivateKey = useCryptoSession((s) => s.setPrivateKey);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (passphrase: string) => {
    setPending(true);
    setError(null);
    let vault: Awaited<ReturnType<typeof fetchMe>>;
    try {
      vault = await fetchMe();
    } catch (e) {
      setError(unlockErrorMessage(e instanceof UsersApiError ? e.status : null));
      setPending(false);
      return;
    }
    if (!(vault.encryptedPrivateKey && vault.keySalt)) {
      setError(unlockErrorMessage(null));
      setPending(false);
      return;
    }
    try {
      setPrivateKey(
        await unlockIdentity(passphrase, {
          encryptedPrivateKey: vault.encryptedPrivateKey,
          keySalt: vault.keySalt,
          keyParams: vault.keyParams,
        }),
      );
    } catch {
      setError(unlockErrorMessage('wrong-passphrase'));
      setPending(false);
    }
  };

  return (
    <AuthLayout>
      <UnlockForm
        onSubmit={(passphrase) => void submit(passphrase)}
        onSignOut={onSignOut}
        pending={pending}
        error={error}
      />
    </AuthLayout>
  );
}
