/** Presets de mídia (`presets`) e opções de captura derivadas deles (`capture-options`). */

export {
  type AudioCaptureOptions,
  cameraOptions,
  microphoneOptions,
  publishOptions,
  screenVideoOptions,
  type TrackPublishDefaults,
  type VideoCaptureOptions,
} from './capture-options';
export {
  AUDIO_STEREO_HIFI,
  type AudioEncodingPreset,
  CALL_PROFILES,
  CAMERA_1080P30,
  type CallKind,
  type CallQualityProfile,
  type RawAudioConstraints,
  SCREEN_SHARE_1080P60,
  SYSTEM_AUDIO_CONSTRAINTS,
  type VideoEncodingPreset,
  VOICE_MIC_CONSTRAINTS,
} from './presets';
