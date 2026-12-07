import { Heading, TerminalLine } from '@myrooms/ui-native';
import { View } from 'react-native';
import { Screen } from '../../app/screen';

/** Salas: ainda não existem (Fase 2). O estado vazio diz o que vem, sem botão que não faz nada. */
export function RoomsScreen() {
  return (
    <Screen>
      <Heading level={1} prefix={null}>
        salas
      </Heading>
      <View style={{ gap: 8 }}>
        <TerminalLine>nenhuma sala ainda.</TerminalLine>
        <TerminalLine tone="muted">salas de voz, vídeo e chat chegam na próxima fase.</TerminalLine>
      </View>
    </Screen>
  );
}
