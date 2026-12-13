import { opacity } from '@myrooms/design-tokens';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Frosted } from '../foundations/frosted';
import { MonoText } from '../foundations/mono-text';
import { FONT, fontSize, spacing, usePalette } from '../foundations/theme';
import { TerminalLine } from '../terminal-line/terminal-line';
import { AttachmentChip } from './attachment-chip';
import { composerState, MESSAGE_LIMIT } from './chat-format';

/** Altura mínima do campo e lado do botão `↵`: os dois formam um quadrado lado a lado. */
const CONTROL = 44;

export interface ComposerProps {
  /** Devolve `null` se aceitou a mensagem, ou o texto do erro (o campo é mantido). */
  onSend: (text: string) => Promise<string | null>;
  onTyping?: (() => void) | undefined;
  disabled?: boolean | undefined;
  limit?: number | undefined;
  /** Mostra o `[+]`; a tela abre o seletor de arquivos (o app escolhe, o compositor só mostra). */
  onAttach?: (() => void) | undefined;
  /** O arquivo escolhido: vira a etiqueta acima do campo e a legenda passa a ser opcional. */
  attachment?: { name: string; sizeLabel: string } | null | undefined;
  /** Tira o arquivo escolhido. */
  onRemoveAttachment?: (() => void) | undefined;
  /** Por que o arquivo escolhido não serve (ex.: grande demais), em texto. */
  attachmentError?: string | null | undefined;
}

/** Abaixo do campo: o contador `n/4000` (quando há texto) e o erro, em texto. */
function Notes({
  state,
  limit,
  problem,
}: {
  state: ReturnType<typeof composerState>;
  limit: number;
  problem: string | null | undefined;
}) {
  return (
    <>
      {state.count > 0 ? (
        <MonoText size="xs" tone={state.over ? 'danger' : 'muted'} style={{ textAlign: 'right' }}>
          {`${state.count}/${limit}${state.over ? ' [acima do limite]' : ''}`}
        </MonoText>
      ) : null}
      {problem ? (
        <TerminalLine tone="danger" accessibilityRole="alert">
          {problem}
        </TerminalLine>
      ) : null}
    </>
  );
}

/** O `[+]` ao lado do campo: do mesmo tamanho do `↵` (quadrado, 44x44). */
function AttachButton({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const palette = usePalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="anexar arquivo"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        width: CONTROL,
        height: CONTROL,
        alignSelf: 'flex-end',
        opacity: disabled ? opacity.disabled : 1,
        borderWidth: 1,
        borderColor: pressed ? palette.fg : palette.border,
      })}
    >
      <Frosted style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <MonoText tone="muted" allowFontScaling={false}>
          [+]
        </MonoText>
      </Frosted>
    </Pressable>
  );
}

/**
 * Compositor (mobile): campo de várias linhas (o `return` do teclado quebra a linha), `↵` quadrado
 * (da altura do campo) e o contador `n/4000` à direita quando há texto. Passando do limite o texto avisa e o envio fica desligado.
 */
export function Composer({
  onSend,
  onTyping,
  disabled = false,
  limit = MESSAGE_LIMIT,
  onAttach,
  attachment,
  onRemoveAttachment,
  attachmentError,
}: ComposerProps) {
  const palette = usePalette();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const state = composerState(text, limit, Boolean(attachment));
  const sendable = !(disabled || busy) && state.canSend;
  const border = focused ? palette.fg : palette.border;
  const problem = error ?? attachmentError;

  const submit = async () => {
    if (!state.canSend || busy || disabled) {
      return;
    }
    setBusy(true);
    const failure = await onSend(text);
    setBusy(false);
    setError(failure);
    if (!failure) {
      setText('');
    }
  };

  return (
    <View style={{ gap: spacing[2] }}>
      {attachment ? (
        <AttachmentChip
          name={attachment.name}
          sizeLabel={attachment.sizeLabel}
          disabled={busy}
          onRemove={() => onRemoveAttachment?.()}
        />
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: spacing[3] }}>
        {onAttach ? <AttachButton onPress={onAttach} disabled={disabled || busy} /> : null}
        <Frosted
          style={{
            flex: 1,
            minHeight: CONTROL,
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: state.over ? palette.danger : border,
          }}
        >
          <TextInput
            accessibilityLabel="mensagem"
            multiline
            editable={!disabled}
            value={text}
            placeholder={attachment ? 'legenda (opcional)' : 'escreva uma mensagem'}
            placeholderTextColor={palette.muted}
            selectionColor={palette.fg}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            onChangeText={(value) => {
              setText(value);
              setError(null);
              onTyping?.();
            }}
            style={{
              position: 'relative',
              zIndex: 1,
              maxHeight: 120,
              color: palette.fg,
              fontFamily: FONT.regular,
              fontSize: fontSize.sm,
              paddingVertical: spacing[2],
              paddingHorizontal: spacing[3],
            }}
          />
        </Frosted>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="enviar"
          accessibilityState={{ disabled: !sendable }}
          disabled={!sendable}
          onPress={() => void submit()}
          style={({ pressed }) => ({
            width: CONTROL,
            height: CONTROL,
            // Sempre 1x1: quando o campo cresce, só ele cresce; o botão fica embaixo, do mesmo tamanho.
            alignSelf: 'flex-end',
            opacity: sendable ? 1 : opacity.disabled,
            borderWidth: 1,
            borderColor: pressed ? palette.fg : palette.border,
          })}
        >
          <Frosted style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
            <MonoText
              tone="muted"
              size="2xl"
              allowFontScaling={false}
              // Caixa de linha igual ao corpo da fonte e sem folga extra: o glifo (que vem de uma
              // fonte de reserva) fica no centro geométrico do botão, na horizontal e na vertical.
              style={{
                lineHeight: fontSize['2xl'],
                textAlign: 'center',
                textAlignVertical: 'center',
                includeFontPadding: false,
              }}
            >
              ↵
            </MonoText>
          </Frosted>
        </Pressable>
      </View>
      <Notes state={state} limit={limit} problem={problem} />
    </View>
  );
}
