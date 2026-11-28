import { createIdentityBundle, validatePinPair } from '@myrooms/crypto-core';
import { keysErrorMessage } from '@myrooms/shared-types';
import { AuthLayout, PinSetupForm } from '@myrooms/ui-native';
import { useState } from 'react';
import { KeysApiError, uploadKeys } from '../../shared/api/index';
import { useCryptoSession } from '../../shared/store/index';

/** Passo 2 do registro: gera a identidade E2EE e envia só o material cifrado. */
export function PinSetupScreen({ onDone }: { onDone: () => void }) {
  const setPrivateKey = useCryptoSession((s) => s.setPrivateKey);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (pin: string) => {
    setPending(true);
    setError(null);
    try {
      const bundle = await createIdentityBundle(pin);
      await uploadKeys(bundle.upload);
      setPrivateKey(bundle.privateKey);
      onDone();
    } catch (e) {
      setError(keysErrorMessage(e instanceof KeysApiError ? e.status : null));
    } finally {
      setPending(false);
    }
  };

  return (
    <AuthLayout>
      <PinSetupForm
        validate={validatePinPair}
        onSubmit={(pin) => void submit(pin)}
        pending={pending}
        error={error}
      />
    </AuthLayout>
  );
}
