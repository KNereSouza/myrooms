import { describe, expect, it } from 'vitest';
import {
  screenAudioPlan,
  screenCaptureOptions,
} from '../../../../renderer/src/features/media-call/screen-audio';

/** Spec `chamadas.md`, itens 62, 63 e 65: o áudio do sistema só vai se a separação da voz for confirmada. */
describe('screenCaptureOptions', () => {
  it('62. pede o áudio sem o do próprio app e sem tocar de novo nas caixas', () => {
    const options = screenCaptureOptions();

    expect(options.audio).toMatchObject({ restrictOwnAudio: true });
    expect(options.suppressLocalAudioPlayback).toBe(true);
  });

  it('50. 1080p a 60 fps, para movimento', () => {
    expect(screenCaptureOptions()).toMatchObject({
      resolution: { width: 1920, height: 1080, frameRate: 60 },
      contentHint: 'motion',
    });
  });

  it('o áudio do sistema não passa por cancelamento de eco nem ganho (é música, não voz)', () => {
    expect(screenCaptureOptions().audio).toMatchObject({
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    });
  });
});

describe('screenAudioPlan', () => {
  it('63. a faixa de áudio confirma a separação: publica o áudio', () => {
    expect(screenAudioPlan({ hasAudioTrack: true, restrictOwnAudio: true })).toBe('publish');
  });

  it('63. a faixa não confirma (false ou ausente): não publica o áudio, avisa "use fones"', () => {
    expect(screenAudioPlan({ hasAudioTrack: true, restrictOwnAudio: false })).toBe('unconfirmed');
    expect(screenAudioPlan({ hasAudioTrack: true, restrictOwnAudio: undefined })).toBe(
      'unconfirmed',
    );
  });

  it('65. nenhuma faixa de áudio (sem suporte ou permissão negada): só vídeo', () => {
    expect(screenAudioPlan({ hasAudioTrack: false, restrictOwnAudio: undefined })).toBe('none');
  });
});
