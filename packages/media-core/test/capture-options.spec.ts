import { describe, expect, it } from 'vitest';
import {
  cameraOptions,
  microphoneOptions,
  publishOptions,
  screenVideoOptions,
} from '../src/capture-options';

/** Spec `chamadas.md`, itens 50 e 67: as opções de captura vêm dos presets do `media-core`. */
describe('microphoneOptions', () => {
  it('67. o cancelamento de eco do microfone fica LIGADO (as caixas não voltam para a chamada)', () => {
    expect(microphoneOptions().echoCancellation).toBe(true);
  });

  it('50. voz em mono, 48 kHz, sem supressão de ruído agressiva e com ganho automático', () => {
    expect(microphoneOptions()).toEqual({
      echoCancellation: true,
      noiseSuppression: false,
      autoGainControl: true,
      channelCount: 1,
      sampleRate: 48_000,
    });
  });
});

describe('cameraOptions', () => {
  it('50. câmera 1080p a 30 fps', () => {
    expect(cameraOptions()).toEqual({ resolution: { width: 1920, height: 1080, frameRate: 30 } });
  });
});

describe('publishOptions', () => {
  it('50. câmera: 3 Mbps a 30 fps, simulcast e vp9; voz em Opus 128 kbps', () => {
    expect(publishOptions()).toEqual({
      videoCodec: 'vp9',
      simulcast: true,
      videoEncoding: { maxBitrate: 3_000_000, maxFramerate: 30 },
      audioPreset: { maxBitrate: 128_000 },
    });
  });
});

describe('screenVideoOptions', () => {
  it('73. tela do celular: 1080p a 60 fps, para movimento, sem áudio do sistema', () => {
    expect(screenVideoOptions()).toEqual({
      resolution: { width: 1920, height: 1080, frameRate: 60 },
      contentHint: 'motion',
      audio: false,
    });
  });
});
