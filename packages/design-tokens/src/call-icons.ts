/** Grade dos ícones (traço 1,5, `currentColor`, sem preenchimento). */
export const CALL_ICON_SIZE = 24;

const SLASH = 'M4 4L20 20';

const microphone = [
  'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z',
  'M5 11a7 7 0 0 0 14 0',
  'M12 18v3',
];
const camera = ['M3 7h11v10H3z', 'M14 11l7-4v10l-7-4z'];
const screen = ['M3 4h18v12H3z', 'M8 20h8', 'M12 16v4'];

/**
 * Caminhos SVG dos controles da chamada (spec `chamadas.md`, item 92; ADR 014). O estado vai no
 * desenho: a versão `Off` é a ligada com um traço diagonal.
 */
export const callIcons = {
  microphone,
  microphoneOff: [...microphone, SLASH],
  camera,
  cameraOff: [...camera, SLASH],
  screen,
  screenOff: [...screen, SLASH],
  leave: ['M3 15c5-4 13-4 18 0l-2 3-3-2v-2c-2-1-6-1-8 0v2l-3 2z'],
  chat: ['M4 5h16v11H9l-5 4z'],
  back: ['M15 5l-7 7 7 7'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  expand: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
} as const;

export type CallIconName = keyof typeof callIcons;

export const CALL_ICON_NAMES = Object.keys(callIcons) as CallIconName[];
