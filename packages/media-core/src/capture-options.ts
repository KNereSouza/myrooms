import { CALL_PROFILES } from './presets';

/** Opções de captura e publicação em forma simples: servem ao `livekit-client` (desktop e celular) sem importá-lo. */
export interface AudioCaptureOptions {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
  channelCount: number;
  sampleRate: number;
}

export interface VideoCaptureOptions {
  resolution?: { width: number; height: number; frameRate: number };
}

export interface TrackPublishDefaults {
  videoCodec: 'vp9' | 'av1' | 'h264' | 'vp8';
  simulcast: boolean;
  videoEncoding?: { maxBitrate: number; maxFramerate: number };
  audioPreset: { maxBitrate: number };
}

/** Microfone da chamada: voz (eco cancelado), do preset `voice`. */
export function microphoneOptions(): AudioCaptureOptions {
  const { echoCancellation, noiseSuppression, autoGainControl, channelCount, sampleRate } =
    CALL_PROFILES.voice.audioConstraints;
  return { echoCancellation, noiseSuppression, autoGainControl, channelCount, sampleRate };
}

/** Câmera: 1080p a 30 fps (preset `video`). */
export function cameraOptions(): VideoCaptureOptions {
  const video = CALL_PROFILES.video.video;
  return video
    ? { resolution: { width: video.width, height: video.height, frameRate: video.maxFramerate } }
    : {};
}

/** Como publicar: codec, simulcast e taxas dos presets (câmera e voz). */
export function publishOptions(): TrackPublishDefaults {
  const video = CALL_PROFILES.video.video;
  return {
    videoCodec: CALL_PROFILES.video.codec,
    simulcast: CALL_PROFILES.video.simulcast,
    ...(video
      ? { videoEncoding: { maxBitrate: video.maxBitrate, maxFramerate: video.maxFramerate } }
      : {}),
    audioPreset: { maxBitrate: CALL_PROFILES.voice.audio.maxBitrate },
  };
}
