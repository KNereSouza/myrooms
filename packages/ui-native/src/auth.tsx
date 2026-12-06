import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { AUTH_PROVIDERS, type AuthProvider } from './auth-providers';
import { Button } from './button';
import { CipherRain } from './cipher-rain';
import { Heading } from './heading';
import { Input } from './input';
import { Loading } from './loading';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { SCREEN_GUTTER, spacing, usePalette } from './theme';
import { Wordmark } from './wordmark';

/**
 * Moldura das telas de acesso: chuva de ciphertext nas laterais, wordmark em loop, painel com fade.
 */
export function AuthLayout({ children }: { children: ReactNode }) {
  const palette = usePalette();
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(fade, { toValue: 1, duration: 300, useNativeDriver: true }).start();
  }, [fade]);
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ flex: 1, backgroundColor: palette.bg }}
    >
      <CipherRain gutter={SCREEN_GUTTER} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          gap: spacing[12],
          paddingHorizontal: SCREEN_GUTTER,
          paddingVertical: spacing[12],
        }}
      >
        <Wordmark mode="loop" size="md" />
        <Animated.View style={{ opacity: fade, gap: spacing[6] }}>{children}</Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

interface ProviderButtonsProps {
  verb: string;
  onProvider: (provider: AuthProvider) => void;
  pending?: AuthProvider | null | undefined;
  providers?: readonly AuthProvider[] | undefined;
}

function ProviderButtons({
  verb,
  onProvider,
  pending = null,
  providers = AUTH_PROVIDERS,
}: ProviderButtonsProps) {
  return (
    <View style={{ gap: spacing[3] }}>
      {providers.map((p) => (
        <Button
          key={p}
          label={`${verb} com ${p}${pending === p ? '...' : ''}`}
          disabled={pending !== null}
          onPress={() => onProvider(p)}
        />
      ))}
    </View>
  );
}

function Title({
  title,
  line,
  lineTone = 'muted',
}: {
  title: string;
  line: string;
  lineTone?: 'muted' | 'fg';
}) {
  return (
    <View style={{ gap: spacing[2] }}>
      <Heading level={1}>{title}</Heading>
      <TerminalLine tone={lineTone}>{line}</TerminalLine>
    </View>
  );
}

function SwitchLink({
  question,
  label,
  onPress,
}: {
  question: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
      <MonoText tone="muted" size="xs">
        {question}
      </MonoText>
      <Button variant="link" label={label} onPress={onPress} />
    </View>
  );
}

export interface LoginPanelProps {
  onProvider: (provider: AuthProvider) => void;
  onCreateAccount?: (() => void) | undefined;
  pending?: AuthProvider | null | undefined;
  error?: string | null | undefined;
}

/** Login: só SSO, restrito à allowlist. */
export function LoginPanel({ onProvider, onCreateAccount, pending, error }: LoginPanelProps) {
  return (
    <>
      <Title title="entrar" line="acesso só por convite" />
      <ProviderButtons verb="entrar" onProvider={onProvider} pending={pending} />
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
      {onCreateAccount ? (
        <SwitchLink question="primeira vez?" label="criar conta" onPress={onCreateAccount} />
      ) : null}
    </>
  );
}

export interface RegisterPanelProps {
  onProvider: (provider: AuthProvider) => void;
  onBack?: (() => void) | undefined;
  pending?: AuthProvider | null | undefined;
  error?: string | null | undefined;
}

/** Registro, passo 1: primeiro acesso por SSO com e-mail convidado. */
export function RegisterPanel({ onProvider, onBack, pending, error }: RegisterPanelProps) {
  return (
    <>
      <Title title="criar conta" line="passo 1/2 -- entre com o e-mail convidado" lineTone="fg" />
      <View style={{ gap: spacing[1] }}>
        <TerminalLine>
          o myrooms é por convite: só e-mails liberados por um admin entram.
        </TerminalLine>
        <TerminalLine>no passo 2 você cria a frase-senha que protege suas conversas.</TerminalLine>
      </View>
      <ProviderButtons verb="continuar" onProvider={onProvider} pending={pending} />
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
      {onBack ? <SwitchLink question="já tem conta?" label="entrar" onPress={onBack} /> : null}
    </>
  );
}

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

/** Frase gerada em destaque, com `[copiar]` e `[gerar outra]`. */
function GeneratedPassphrase({
  phrase,
  copyState,
  onCopy,
  onRegenerate,
}: {
  phrase: string;
  copyState: CopyState;
  onCopy: () => void;
  onRegenerate: () => void;
}) {
  const palette = usePalette();
  return (
    <View
      style={{ borderWidth: 1, borderColor: palette.border, padding: spacing[4], gap: spacing[3] }}
    >
      <MonoText selectable accessibilityLabel="frase-senha gerada">
        {phrase}
      </MonoText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[4] }}>
        <Button
          variant="link"
          label={copyState === 'copied' ? 'copiado' : 'copiar'}
          onPress={onCopy}
        />
        <Button variant="link" label="gerar outra" onPress={onRegenerate} />
      </View>
      <TerminalLine tone={copyState === 'failed' ? 'danger' : 'muted'}>
        {copyState === 'failed'
          ? 'não deu para copiar. segure o texto e copie à mão.'
          : 'guarde num gerenciador de senhas. ela não aparece de novo.'}
      </TerminalLine>
    </View>
  );
}

/** Registro, passo 2: criação da frase-senha, com o gerador em primeiro plano. */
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
  const [generated, setGenerated] = useState<string | null>(null);
  const [copyState, setCopyState] = useState<CopyState>('idle');
  const [fieldError, setFieldError] = useState<string | null>(null);

  const applyGenerated = () => {
    const phrase = generate();
    setGenerated(phrase);
    setPassphrase(phrase);
    setConfirmation(phrase);
    setCopyState('idle');
    setFieldError(null);
  };
  const copyGenerated = async () => {
    if (!generated) {
      return;
    }
    try {
      await copy(generated);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };
  const edit = (setter: (v: string) => void) => (value: string) => {
    setter(value);
    setGenerated(null);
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
      <Title title="frase-senha" line="passo 2/2 -- proteja suas chaves" lineTone="fg" />
      <View style={{ gap: spacing[1] }}>
        <TerminalLine>
          a frase-senha tranca sua chave privada. ela nunca sai do aparelho.
        </TerminalLine>
        <TerminalLine>sem ela não há como recuperar suas conversas. guarde-a bem.</TerminalLine>
      </View>
      <View style={{ gap: spacing[4] }}>
        {generated ? (
          <GeneratedPassphrase
            phrase={generated}
            copyState={copyState}
            onCopy={() => void copyGenerated()}
            onRegenerate={applyGenerated}
          />
        ) : (
          <Button label="gerar frase-senha" onPress={applyGenerated} disabled={pending} />
        )}
        <Input
          label="frase-senha"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          editable={!pending}
          value={passphrase}
          onChangeText={edit(setPassphrase)}
          hint={`${minLength}+ caracteres, ou gere uma acima.`}
        />
        <Input
          label="confirmar"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          editable={!pending}
          value={confirmation}
          onChangeText={edit(setConfirmation)}
          onSubmitEditing={submit}
          error={fieldError}
        />
      </View>
      {pending ? (
        <Loading label="gerando chaves..." />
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
      <Title title="desbloquear" line="cofre trancado -- digite sua frase-senha" lineTone="fg" />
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
        <Loading label="abrindo cofre..." />
      ) : (
        <Button label="desbloquear" onPress={submit} disabled={passphrase.length === 0} />
      )}
      <View style={{ gap: spacing[1] }}>
        <TerminalLine>esqueceu? sem a frase-senha o cofre não abre, nem por nós.</TerminalLine>
        <View style={{ flexDirection: 'row' }}>
          <Button variant="link" label="sair" onPress={onSignOut} disabled={pending} />
        </View>
      </View>
    </>
  );
}
