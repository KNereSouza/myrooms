import { describe, expect, it } from 'vitest';
import {
  createScreenSelection,
  grantFor,
  systemAudioSupported,
} from '../../../main/media/display-media';

const sources = [{ id: 'screen:1:0' }, { id: 'window:7:0' }];

/** Spec `chamadas.md`, itens 61, 62 e 65: o main concede só a fonte escolhida, uma vez. */
describe('createScreenSelection', () => {
  it('61. sem escolha, não há o que conceder', () => {
    expect(createScreenSelection().take()).toBeNull();
  });

  it('61. a escolha vale uma vez só', () => {
    const selection = createScreenSelection();
    selection.select('screen:1:0', true);

    expect(selection.take()).toEqual({ sourceId: 'screen:1:0', withSystemAudio: true });
    expect(selection.take()).toBeNull();
  });

  it('61. uma escolha nova substitui a anterior', () => {
    const selection = createScreenSelection();
    selection.select('screen:1:0', true);
    selection.select('window:7:0', false);

    expect(selection.take()).toEqual({ sourceId: 'window:7:0', withSystemAudio: false });
  });
});

describe('systemAudioSupported', () => {
  it('só onde o Electron 45 captura o áudio do sistema (Windows); o resto, só vídeo', () => {
    expect(systemAudioSupported('win32')).toBe(true);
    expect(systemAudioSupported('darwin')).toBe(false);
    expect(systemAudioSupported('linux')).toBe(false);
  });
});

describe('grantFor', () => {
  it('61. sem escolha: nega', () => {
    expect(grantFor(null, sources, 'win32')).toBeNull();
  });

  it('61. a fonte escolhida sumiu: nega', () => {
    expect(
      grantFor({ sourceId: 'window:99:0', withSystemAudio: false }, sources, 'win32'),
    ).toBeNull();
  });

  it('61. concede só a fonte escolhida', () => {
    expect(grantFor({ sourceId: 'window:7:0', withSystemAudio: false }, sources, 'win32')).toEqual({
      video: { id: 'window:7:0' },
    });
  });

  it('62. com áudio no Windows: pede o loopback', () => {
    expect(grantFor({ sourceId: 'screen:1:0', withSystemAudio: true }, sources, 'win32')).toEqual({
      video: { id: 'screen:1:0' },
      audio: 'loopback',
    });
  });

  it('65. com áudio onde não há suporte: só vídeo', () => {
    expect(grantFor({ sourceId: 'screen:1:0', withSystemAudio: true }, sources, 'darwin')).toEqual({
      video: { id: 'screen:1:0' },
    });
    expect(grantFor({ sourceId: 'screen:1:0', withSystemAudio: true }, sources, 'linux')).toEqual({
      video: { id: 'screen:1:0' },
    });
  });
});
