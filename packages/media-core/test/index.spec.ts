import { describe, expect, it } from 'vitest';
import { CALL_PROFILES, SCREEN_SHARE_1080P60, SYSTEM_AUDIO_CONSTRAINTS } from '../src/index';

describe('media presets', () => {
  it('screen share é 1080p60 a 6 Mbps', () => {
    expect(SCREEN_SHARE_1080P60).toEqual({
      width: 1920,
      height: 1080,
      maxFramerate: 60,
      maxBitrate: 6_000_000,
    });
  });

  it('áudio do sistema não sofre processamento', () => {
    expect(SYSTEM_AUDIO_CONSTRAINTS.echoCancellation).toBe(false);
    expect(SYSTEM_AUDIO_CONSTRAINTS.noiseSuppression).toBe(false);
    expect(SYSTEM_AUDIO_CONSTRAINTS.autoGainControl).toBe(false);
    expect(CALL_PROFILES.screen.audio.maxBitrate).toBe(128_000);
  });
});
