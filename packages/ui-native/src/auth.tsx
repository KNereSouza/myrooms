import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Button } from './button';
import { CipherRain } from './cipher-rain';
import { Heading } from './heading';
import { Input } from './input';
import { Loading } from './loading';
import { MonoText } from './mono-text';
import { TerminalLine } from './terminal-line';
import { spacing, usePalette } from './theme';
import { SCREEN_GUTTER, Wordmark } from './wordmark';

export type AuthProvider = 'google' | 'github';
export const AUTH_PROVIDERS: readonly AuthProvider[] = ['google', 'github'];

/** Moldura das telas de acesso: chuva de ciphertext nas laterais, wordmark em loop, painel com fade. */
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
        <TerminalLine>no passo 2 você cria o pin mestre que protege suas conversas.</TerminalLine>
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

export interface PinSetupFormProps {
  onSubmit: (pin: string) => void;
  /** Use `validatePinPair` do `@myrooms/crypto-core`. */
  validate: (pin: string, confirmation: string) => string | null;
  pending?: boolean | undefined;
  error?: string | null | undefined;
}

/** Registro, passo 2: criação do PIN mestre. */
export function PinSetupForm({ onSubmit, validate, pending = false, error }: PinSetupFormProps) {
  const [pin, setPin] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const submit = () => {
    const invalid = validate(pin, confirmation);
    setFieldError(invalid);
    if (!invalid) onSubmit(pin);
  };
  return (
    <>
      <Title title="pin mestre" line="passo 2/2 -- proteja suas chaves" lineTone="fg" />
      <View style={{ gap: spacing[1] }}>
        <TerminalLine>
          o pin cifra sua chave privada neste dispositivo. ele nunca é enviado.
        </TerminalLine>
        <TerminalLine>sem o pin não há como recuperar suas conversas. guarde-o bem.</TerminalLine>
      </View>
      <View style={{ gap: spacing[4] }}>
        <Input
          label="pin"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          editable={!pending}
          value={pin}
          onChangeText={(v) => {
            setPin(v);
            setFieldError(null);
          }}
          hint="6+ caracteres. uma frase vale mais que números."
        />
        <Input
          label="confirmar pin"
          secureTextEntry
          autoComplete="new-password"
          textContentType="newPassword"
          editable={!pending}
          value={confirmation}
          onChangeText={(v) => {
            setConfirmation(v);
            setFieldError(null);
          }}
          onSubmitEditing={submit}
          error={fieldError}
        />
      </View>
      {pending ? (
        <Loading label="gerando chaves..." />
      ) : (
        <Button label="criar pin" onPress={submit} />
      )}
      {error ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {error}
        </TerminalLine>
      ) : null}
    </>
  );
}
