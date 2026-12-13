import type { CallParticipantRow } from './call-store';

/** O estado de um participante em texto (nunca só cor ou ícone): spec `chamadas.md`, itens 40 e 46. */
export function participantStatus(
  row: Pick<CallParticipantRow, 'microphone' | 'camera' | 'screen' | 'speaking' | 'keyless'>,
): string {
  if (row.keyless) {
    return 'sem chave';
  }
  return [
    row.microphone ? 'microfone ligado' : 'microfone desligado',
    row.camera ? 'câmera ligada' : 'câmera desligada',
    ...(row.screen ? ['compartilhando a tela'] : []),
    ...(row.speaking ? ['falando'] : []),
  ].join(' · ');
}

/** "em chamada · Bia, Caio" para a sala que tem gente na chamada; `null` se não tem ninguém. */
export function activeLabel(
  participantIds: string[] | undefined,
  nameOf: (userId: string) => string,
): string | null {
  return participantIds && participantIds.length > 0
    ? `em chamada · ${participantIds.map(nameOf).join(', ')}`
    : null;
}
