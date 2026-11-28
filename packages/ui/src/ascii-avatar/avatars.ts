/** 128 emoticons ASCII — o sistema de avatares da marca (nunca imagem, nunca emoji). */
// biome-ignore format: grade 8x16 mantida para leitura
export const AVATARS: readonly string[] = [
  // Clássicos
  '^_^', 'o_o', '>_<', '-_-', '*_*', '=_=', '~_~', '._.',
  ';_;', 'T_T', 'x_x', 'O_O', '@_@', '$_$', '#_#', '+_+',
  // Boca de traço
  '^-^', 'o-o', '>-<', '*-*', '=-=', '~-~', ';-;', '+-+',
  'O-O', '@-@', '$-$', '#-#', 'x-x', 'T-T', '0-0', '!-!',
  // Boca de til
  '^~^', 'o~o', '>~<', '*~*', '=~=', ';~;', '+~+', 'O~O',
  '@~@', '$~$', '#~#', 'x~x', 'T~T', '.~.', '0~0', '!~!',
  // Boca de ponto
  '^.^', 'o.o', '>.<', '*.*', '=.=', ';.;', '+.+', 'O.O',
  '@.@', '$.$', '#.#', 'x.x', 'T.T', '-.+', '0.0', '!.!',
  // Boca w
  '^w^', 'owo', '>w<', '*w*', '=w=', ';w;', '+w+', 'OwO',
  '@w@', '$w$', '#w#', 'xwx', 'TwT', '.w.', '0w0', '!w!',
  // Boca v
  '^v^', 'ovo', '>v<', '*v*', '=v=', ';v;', '+v+', 'OvO',
  '@v@', '$v$', '#v#', 'xvx', 'TvT', '.v.', '0v0', '!v!',
  // Assimétricos / piscadas
  '^_o', 'o_^', ';_^', '^_;', '*_o', 'o_*', '~_o', 'o_~',
  '>_o', 'o_<', 'O_o', 'o_O', '0_o', 'o_0', '@_o', 'o_@',
  // Especiais
  '>:)', ':3', ':D', ':P', ':/', ':|', ':O', ';)',
  '>()', '<>_<>', '=3=', '^3^', 'o3o', ';3;', '*3*', 'uwu',
];

/**
 * Escolhe um avatar de forma determinística. Aceita um índice numérico ou qualquer id
 * string (ex.: UUID do usuário), que é reduzido por hash FNV-1a.
 */
export function getAvatar(seed: number | string): string {
  const n = typeof seed === 'number' ? Math.abs(Math.trunc(seed)) : fnv1a(seed);
  return AVATARS[n % AVATARS.length] ?? '^_^';
}

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
