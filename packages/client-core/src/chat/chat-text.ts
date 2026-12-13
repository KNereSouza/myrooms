import { GROUP_MEMBERS } from '@myrooms/shared-types';
import type { ChatAttachment } from './chat-types';

/** Textos e limites do chat (as mensagens que a pessoa lê e os tamanhos de página e de tempo). */

/** Texto que aparece no lugar de uma mensagem que não decifra. */
export const UNREADABLE_TEXT = '[mensagem ilegível]';
export const PAGE_SIZE = 50;
export const TYPING_SHOW_MS = 4000;
export const TYPING_SEND_MS = 2000;
export const NOT_OPEN = 'essa sala não está aberta.';
export const NO_VAULT = 'desbloqueie o cofre para continuar.';
export const NO_KEYS = 'alguém ainda não criou a frase-senha.';
export const TOO_FEW = `um grupo precisa de pelo menos ${GROUP_MEMBERS.min} pessoas.`;
export const TOO_LONG = 'mensagem longa demais (máximo 4.000 caracteres).';
export const OFFLINE = 'sem conexão. toque em [tentar de novo].';
export const NO_FILES = 'anexos indisponíveis agora.';
export const NO_ATTACHMENT = 'esse anexo não está disponível.';
export const ALREADY_DOWNLOADING = 'esse anexo já está sendo baixado.';
export const MAX_NAME_CHARS = 255;
export const UNREADABLE_ATTACHMENT: ChatAttachment = {
  name: '',
  mime: '',
  size: 0,
  unreadable: true,
  transfer: 'idle',
};
