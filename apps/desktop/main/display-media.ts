/** A fonte de tela escolhida pela pessoa, à espera do próximo `getDisplayMedia`. */
export interface ScreenChoice {
  sourceId: string;
  withSystemAudio: boolean;
}

/** Guarda a escolha mais recente; quem consome (`take`) a esvazia: vale **uma vez**. */
export function createScreenSelection() {
  let current: ScreenChoice | null = null;
  return {
    select(sourceId: string, withSystemAudio: boolean): void {
      current = { sourceId, withSystemAudio };
    },
    take(): ScreenChoice | null {
      const choice = current;
      current = null;
      return choice;
    },
  };
}

/**
 * Onde o Electron 45 captura o áudio do sistema (`loopback`): só no Windows (a documentação da API
 * diz "currently only supported on Windows"). Nos outros, só vídeo, com o aviso `sem áudio do sistema`.
 */
export function systemAudioSupported(platform: NodeJS.Platform): boolean {
  return platform === 'win32';
}

export interface DisplayGrant<S> {
  video: S;
  audio?: 'loopback';
}

/** O que `setDisplayMediaRequestHandler` concede: só a fonte escolhida, ou nada (nega). */
export function grantFor<S extends { id: string }>(
  choice: ScreenChoice | null,
  sources: S[],
  platform: NodeJS.Platform,
): DisplayGrant<S> | null {
  const video = choice ? sources.find((s) => s.id === choice.sourceId) : undefined;
  if (!choice || !video) {
    return null;
  }
  return choice.withSystemAudio && systemAudioSupported(platform)
    ? { video, audio: 'loopback' }
    : { video };
}
