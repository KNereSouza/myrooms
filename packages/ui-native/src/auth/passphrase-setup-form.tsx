import { useState } from 'react';
import { View } from 'react-native';
import { Button } from '../button/button';
import { spacing } from '../foundations/theme';
import { Input } from '../input/input';
import { Loading } from '../loading/loading';
import { TerminalLine } from '../terminal-line/terminal-line';
import { Title } from './auth-parts';

export interface PassphraseSetupFormProps {
  /** Recebe a frase-senha já validada. */
  onSubmit: (passphrase: string) => void;
  /** Use `validatePassphrasePair` do `@myrooms/crypto-core`. */
  validate: (passphrase: string, confirmation: string) => string | null;
  /** Use `generatePassphrase` do `@myrooms/crypto-core`. */
  generate: () => string;
  /** Copia para a área de transferência (no app, `expo-clipboard`). */
  copy: (text: string) => Promise<void>;
  /** Mínimo de caracteres, só para o texto de ajuda (`PASSPHRASE_MIN_LENGTH`). */
  minLength: number;
  pending?: boolean | undefined;
  error?: string | null | undefined;
}

type CopyState = 'idle' | 'copied' | 'failed';

/**
 * Registro, passo 2: criação da frase-senha. O gerador só preenche os dois campos (e os revela);
 * `[copiar]` copia o que está no campo. Quem preferir digita a própria.
 */
export function PassphraseSetupForm({
  onSubmit,
  validate,
  generate,
  copy,
  minLength,
  pending = false,
  error,
}: PassphraseSetupFormProps) {
  const [passphrase, setPassphrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [fieldError, setFieldError] = useState<string | null>(null);

  const applyGenerated = () => {
    const phrase = generate();
    setPassphrase(phrase);
    setConfirmation(phrase);
    setRevealed(true);
    setGenerated(true);
    setCopyState('idle');
    setFieldError(null);
  };
  const copyPassphrase = async () => {
    try {
      await copy(passphrase);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };
  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setGenerated(false);
    setCopyState('idle');
    setFieldError(null);
  };
  const submit = () => {
    const invalid = validate(passphrase, confirmation);
    setFieldError(invalid);
    if (!invalid) {
      onSubmit(passphrase);
    }
  };
  return (
    <>
      <Title title="frase-senha" line="passo 2/2: proteja suas chaves" lineTone="fg" />
      <View style={{ gap: spacing[3] }}>
        <TerminalLine>
          a frase-senha tranca sua chave privada. ela nunca sai do aparelho.
        </TerminalLine>
        <TerminalLine>sem ela não há como recuperar suas conversas. guarde-a bem.</TerminalLine>
      </View>
      <View style={{ gap: spacing[4] }}>
        <View style={{ flexDirection: 'row', gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <Button
              label={generated ? 'gerar outra' : 'gerar frase-senha'}
              onPress={applyGenerated}
              disabled={pending}
            />
          </View>
          <Button
            variant="link"
            label={copyState === 'copied' ? 'copiado' : 'copiar'}
            onPress={() => void copyPassphrase()}
            disabled={pending || passphrase === ''}
          />
        </View>
        <Input
          label="frase-senha"
          secureTextEntry
          revealable
          revealed={revealed}
          onRevealedChange={setRevealed}
          autoComplete="new-password"
          textContentType="newPassword"
          editable={!pending}
          value={passphrase}
          onChangeText={edit(setPassphrase)}
          hint={
            generated
              ? 'guarde num gerenciador de senhas. ela não aparece de novo.'
              : `${minLength}+ caracteres, ou gere uma acima.`
          }
        />
        <Input
          label="confirmar"
          secureTextEntry
          revealable
          revealed={revealed}
          onRevealedChange={setRevealed}
          autoComplete="new-password"
          textContentType="newPassword"
          editable={!pending}
          value={confirmation}
          onChangeText={edit(setConfirmation)}
          onSubmitEditing={submit}
          error={fieldError}
        />
      </View>
      {copyState === 'failed' ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          não deu para copiar. segure o texto e copie à mão.
        </TerminalLine>
      ) : null}
      {pending ? (
        <Loading label="gerando chaves" />
      ) : (
        <Button label="criar frase-senha" onPress={submit} />
      )}
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
    </>
  );
}
