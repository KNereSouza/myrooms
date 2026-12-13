import { CALL_PROFILES } from '@myrooms/media-core';
import type { ScreenShareCaptureOptions } from 'livekit-client';

const SCREEN = CALL_PROFILES.screen;

/**
 * Como capturar a tela: 1080p60 e o áudio do sistema **sem o do próprio app** (`restrictOwnAudio`),
 * para a voz das pessoas da sala não voltar para elas como eco; `suppressLocalAudioPlayback` evita
 * tocar de novo nas caixas. O áudio do sistema não leva cancelamento de eco, ruído nem ganho.
 */
export function screenCaptureOptions(): ScreenShareCaptureOptions {
  const { echoCancellation, noiseSuppression, autoGainControl, channelCount, sampleRate } =
    SCREEN.audioConstraints;
  const video = SCREEN.video;
  return {
    audio: {
      echoCancellation,
      noiseSuppression,
      autoGainControl,
      channelCount,
      sampleRate,
      restrictOwnAudio: true,
    },
    suppressLocalAudioPlayback: true,
    contentHint: 'motion',
    ...(video
      ? { resolution: { width: video.width, height: video.height, frameRate: video.maxFramerate } }
      : {}),
  };
}

/**
 * O que fazer com a faixa de áudio capturada: `publish` só se o navegador **confirmou** que separou
 * o áudio do app (`restrictOwnAudio === true`); sem confirmação, `unconfirmed` (falha fechada: o
 * áudio não vai e a pessoa recebe o aviso `use fones`); sem faixa nenhuma, `none`.
 */
export function screenAudioPlan(track: {
  hasAudioTrack: boolean;
  restrictOwnAudio: boolean | undefined;
}): 'publish' | 'unconfirmed' | 'none' {
  if (!track.hasAudioTrack) {
    return 'none';
  }
  return track.restrictOwnAudio === true ? 'publish' : 'unconfirmed';
}
