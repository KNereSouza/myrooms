import { CALL_PROFILES } from '@myrooms/media-core';
import type {
  AudioCaptureOptions,
  TrackPublishDefaults,
  VideoCaptureOptions,
} from 'livekit-client';

const VIDEO = CALL_PROFILES.video;
const VOICE = CALL_PROFILES.voice;

/** Microfone da chamada: voz (eco cancelado), do preset `voice` do `media-core`. */
export function microphoneOptions(): AudioCaptureOptions {
  const { echoCancellation, noiseSuppression, autoGainControl, channelCount, sampleRate } =
    VOICE.audioConstraints;
  return { echoCancellation, noiseSuppression, autoGainControl, channelCount, sampleRate };
}

/** Câmera: 1080p a 30 fps (preset `video`). */
export function cameraOptions(): VideoCaptureOptions {
  const video = VIDEO.video;
  return video
    ? { resolution: { width: video.width, height: video.height, frameRate: video.maxFramerate } }
    : {};
}

/** Como publicar: codec, simulcast e taxas dos presets (câmera e voz). */
export function publishOptions(): TrackPublishDefaults {
  const video = VIDEO.video;
  return {
    videoCodec: VIDEO.codec,
    simulcast: VIDEO.simulcast,
    ...(video
      ? { videoEncoding: { maxBitrate: video.maxBitrate, maxFramerate: video.maxFramerate } }
      : {}),
    audioPreset: { maxBitrate: VOICE.audio.maxBitrate },
  };
}
