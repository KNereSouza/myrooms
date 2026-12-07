import { Heading, TerminalLine } from '@myrooms/ui';

/** Salas: ainda não existem (Fase 2). O estado vazio já diz o que vem, sem botão que não faz nada. */
export function RoomsScreen() {
  return (
    <section className="flex flex-col gap-4">
      <Heading level={1}>salas</Heading>
      <TerminalLine>nenhuma sala ainda.</TerminalLine>
      <TerminalLine tone="muted">salas de voz, vídeo e chat chegam na próxima fase.</TerminalLine>
    </section>
  );
}
