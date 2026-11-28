/**
 * Presets de mídia do myrooms para LiveKit.
 * Objetos puros (sem dependência de runtime) compatíveis com `VideoEncoding`,
 * `ScreenShareCaptureOptions` e `AudioCaptureOptions` do `livekit-client`.
 */

export interface VideoEncodingPreset {
  readonly width: number;
  readonly height: number;
  readonly maxFramerate: number;
  readonly maxBitrate: number;
}

export interface AudioEncodingPreset {
  readonly maxBitrate: number;
  readonly channelCount: 1 | 2;
}

export interface RawAudioConstraints {
  readonly echoCancellation: boolean;
  readonly noiseSuppression: boolean;
  readonly autoGainControl: boolean;
  readonly channelCount: 1 | 2;
  readonly sampleRate: number;
}

/** Compartilhamento de tela em alta fidelidade: 1080p @ 60fps, 6 Mbps. */
export const SCREEN_SHARE_1080P60: VideoEncodingPreset = {
  width: 1920,
  height: 1080,
  maxFramerate: 60,
  maxBitrate: 6_000_000,
} as const;

/** Câmera 1080p @ 30fps. */
export const CAMERA_1080P30: VideoEncodingPreset = {
  width: 1920,
  height: 1080,
  maxFramerate: 30,
  maxBitrate: 3_000_000,
} as const;

/** Opus estéreo 128 kbps (música / áudio do sistema). */
export const AUDIO_STEREO_HIFI: AudioEncodingPreset = {
  maxBitrate: 128_000,
  channelCount: 2,
} as const;

/** Captura de áudio do sistema/música: sem nenhum processamento de voz. */
export const SYSTEM_AUDIO_CONSTRAINTS: RawAudioConstraints = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false,
  channelCount: 2,
  sampleRate: 48_000,
} as const;

/** Microfone de voz: processamento leve para conversas. */
export const VOICE_MIC_CONSTRAINTS: RawAudioConstraints = {
  echoCancellation: true,
  noiseSuppression: false,
  autoGainControl: true,
  channelCount: 1,
  sampleRate: 48_000,
} as const;

export type CallKind = 'voice' | 'video' | 'screen';

export interface CallQualityProfile {
  readonly kind: CallKind;
  readonly video: VideoEncodingPreset | null;
  readonly audio: AudioEncodingPreset;
  readonly audioConstraints: RawAudioConstraints;
  /** Simulcast desativado para screen share para não degradar a camada principal. */
  readonly simulcast: boolean;
  readonly codec: 'vp9' | 'av1' | 'h264' | 'vp8';
}

export const CALL_PROFILES: Readonly<Record<CallKind, CallQualityProfile>> = {
  voice: {
    kind: 'voice',
    video: null,
    audio: AUDIO_STEREO_HIFI,
    audioConstraints: VOICE_MIC_CONSTRAINTS,
    simulcast: false,
    codec: 'vp9',
  },
  video: {
    kind: 'video',
    video: CAMERA_1080P30,
    audio: AUDIO_STEREO_HIFI,
    audioConstraints: VOICE_MIC_CONSTRAINTS,
    simulcast: true,
    codec: 'vp9',
  },
  screen: {
    kind: 'screen',
    video: SCREEN_SHARE_1080P60,
    audio: AUDIO_STEREO_HIFI,
    audioConstraints: SYSTEM_AUDIO_CONSTRAINTS,
    simulcast: false,
    codec: 'vp9',
  },
};
