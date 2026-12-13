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

/** O aviso de permissão negada: a tela oferece o atalho para os ajustes do sistema (item 70). */
export function needsSystemSettings(notice: string | null): boolean {
  return notice?.includes('configurações do sistema') ?? false;
}
