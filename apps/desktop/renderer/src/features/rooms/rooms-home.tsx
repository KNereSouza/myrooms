import { TerminalLine } from '@myrooms/ui';

/** Nenhuma sala aberta: um aviso do que fazer. */
export function RoomsHome() {
  return (
    <div className="flex flex-col gap-2">
      <TerminalLine>escolha uma sala, ou comece uma conversa pelos seus amigos.</TerminalLine>
      <TerminalLine>
        as mensagens são cifradas neste aparelho. o servidor só guarda o que não lê.
      </TerminalLine>
    </div>
  );
}
