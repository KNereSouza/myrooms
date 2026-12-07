import { PASSPHRASE_MIN_LENGTH, validatePassphrasePair } from '@myrooms/crypto-core';
import { Button, ChangePassphraseForm, Heading, TerminalLine } from '@myrooms/ui';
import { useServices } from '../../shared/services/index';
import { useCryptoSession } from '../../shared/store/index';

/**
 * Chave E2EE: bloquear agora (tira a chave privada da memória; o app pede a frase-senha de novo) e
 * trocar a frase-senha (só o cofre é recifrado; a chave não muda).
 */
export function KeySection() {
  const { changePassphrase } = useServices();
  const lock = useCryptoSession((s) => s.setPrivateKey);

  return (
    <div className="flex max-w-xl flex-col gap-8">
      <section className="flex flex-col gap-3">
        <Heading level={2}>bloquear agora</Heading>
        <TerminalLine>
          tira a chave deste aparelho da memória. a frase-senha volta a ser pedida.
        </TerminalLine>
        <div>
          <Button onClick={() => lock(null)}>bloquear</Button>
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <Heading level={2}>trocar a frase-senha</Heading>
        <ChangePassphraseForm
          validate={validatePassphrasePair}
          minLength={PASSPHRASE_MIN_LENGTH}
          onSubmit={changePassphrase}
        />
      </section>
    </div>
  );
}
