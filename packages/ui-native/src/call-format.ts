export type CallBarStatus = 'connecting' | 'connected' | 'reconnecting' | 'ended';
export type CallControl = 'microphone' | 'camera' | 'screen' | 'leave';

/** Menor lado de um alvo de toque (spec `chamadas.md`, item 57). */
export const TOUCH_TARGET = 44;

/** Separa o quadro em destaque (a tela compartilhada) do resto; sem destaque, tudo fica na grade. */
export function splitFeatured<T extends { id: string }>(
  items: T[],
  featuredId: string | undefined,
): { featured: T | null; rest: T[] } {
  const featured = items.find((item) => item.id === featuredId) ?? null;
  return { featured, rest: featured ? items.filter((item) => item !== featured) : items };
}

/** Quais controles a barra mostra: `[tela]` some onde o aparelho não compartilha (iOS). */
export function callControls(input: {
  status: CallBarStatus;
  screenSupported: boolean;
}): CallControl[] {
  if (input.status === 'ended') {
    return [];
  }
  if (input.status === 'connecting') {
    return ['leave'];
  }
  return input.screenSupported
    ? ['microphone', 'camera', 'screen', 'leave']
    : ['microphone', 'camera', 'leave'];
}

const LABEL: Record<CallControl, string> = {
  microphone: 'microfone',
  camera: 'câmera',
  screen: 'compartilhar a tela',
  leave: 'sair da chamada',
};

/** O nome acessível do botão de ícone (o substantivo). */
export const controlLabel = (control: CallControl): string => LABEL[control];

/** A dica do botão: o verbo que o toque faz, conforme esteja ligado ou não. */
export function controlHint(control: CallControl, on: boolean): string {
  switch (control) {
    case 'microphone':
      return on ? 'desligar o microfone' : 'ligar o microfone';
    case 'camera':
      return on ? 'desligar a câmera' : 'ligar a câmera';
    case 'screen':
      return on ? 'parar de compartilhar a tela' : 'compartilhar a tela';
    default:
      return LABEL.leave;
  }
}
