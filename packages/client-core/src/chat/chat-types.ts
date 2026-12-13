import type {
  ClientWsEvent,
  PublicUser,
  RoomDetail,
  RoomSummary,
  ServerWsEvent,
} from '@myrooms/shared-types';
import type { RoomsApi } from '../api/rooms-api';
import type { DownloadResult, StorageApi } from './attachments';

/** Quem está logada e com o cofre aberto. `null`: bloqueada (nada se cifra nem se abre). */
export interface ChatSelf {
  id: string;
  /** Chave pública (SPKI, Base64): é para ela que a RoomKey é selada. */
  publicKey: string;
  privateKey: CryptoKey;
}

export interface ChatDeps {
  api: RoomsApi;
  /**
   * Envia pelo WebSocket. `false` se não há conexão (nada foi enviado). Pode ser assíncrono (no
   * desktop o socket vive no processo main, atrás de um IPC).
   */
  send(event: ClientWsEvent): boolean | Promise<boolean>;
  self(): ChatSelf | null;
  /** UUID novo (o id da mensagem é escolhido pelo cliente). Padrão: `crypto.randomUUID`. */
  uuid?: () => string;
  /** Anexos: URL assinada e blob direto no bucket. Sem isso, `attach` e `download` recusam. */
  storage?: StorageApi;
}

export type MessageStatus = 'sending' | 'sent' | 'failed';

/** `idle`: ainda não baixado (só o cartão); o resto acompanha o `download`. */
export type AttachmentTransfer = 'idle' | 'downloading' | 'ready' | 'failed';

/** O cartão do anexo: nome, tipo e tamanho vêm dos metadados decifrados (o blob não é baixado). */
export interface ChatAttachment {
  name: string;
  mime: string;
  /** Tamanho do arquivo claro, em bytes. */
  size: number;
  /** Os metadados não abriram: o cartão vira "[anexo ilegível]". */
  unreadable: boolean;
  transfer: AttachmentTransfer;
  /** Só em `failed`: o que aconteceu, na voz da marca. */
  error?: string;
}

/** O arquivo escolhido para enviar (bytes em claro; só existem no aparelho de quem envia). */
export interface OutgoingFile {
  name: string;
  mime: string;
  bytes: Uint8Array<ArrayBuffer>;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  text: string;
  /** O texto é o aviso de "ilegível": versão de chave que não temos ou bytes que não decifram. */
  unreadable: boolean;
  createdAt: string;
  keyVersion: number;
  status: MessageStatus;
  /** Só em `failed`: o que aconteceu, na voz da marca. */
  error?: string;
  /** Só nas mensagens com anexo. */
  attachment?: ChatAttachment;
}

export type RoomLoad = 'loading' | 'ready' | 'unreadable' | 'error';

/** A sala aberta numa tela: detalhes, mensagens decifradas e o que acontece nela agora. */
export interface RoomView {
  load: RoomLoad;
  error: string | null;
  detail: RoomDetail | null;
  /** Em ordem de envio (a mais antiga primeiro). */
  messages: ChatMessage[];
  /** Cursor da página anterior do histórico; `null` quando não há mais. */
  nextBefore: string | null;
  loadingOlder: boolean;
  /** Ids de quem está digitando agora. */
  typing: string[];
}

export interface NewRoom {
  type: 'dm' | 'group';
  name?: string;
  /** As outras pessoas (a própria é incluída), com a chave pública de cada uma. */
  members: PublicUser[];
}

export interface ChatState {
  rooms: RoomSummary[];
  loaded: boolean;
  error: string | null;
  connected: boolean;
  activeRoomId: string | null;
  views: Record<string, RoomView>;
  loadRooms(): Promise<void>;
  createRoom(input: NewRoom): Promise<{ roomId: string } | { error: string }>;
  openRoom(roomId: string): Promise<void>;
  closeRoom(): void;
  /** Devolve `null` se a mensagem foi aceita para envio, ou a mensagem do erro. */
  send(roomId: string, text: string): Promise<string | null>;
  /**
   * Envia um arquivo (cifrado no aparelho) com legenda opcional. `null` se foi aceito para envio, ou
   * a mensagem do erro.
   */
  attach(roomId: string, file: OutgoingFile, caption: string): Promise<string | null>;
  /** Baixa e decifra o anexo de uma mensagem. Os bytes só passam por aqui: nada fica no estado. */
  download(roomId: string, messageId: string): Promise<DownloadResult>;
  retry(roomId: string, messageId: string): Promise<void>;
  loadOlder(roomId: string): Promise<void>;
  /** A pessoa está digitando (no máximo um aviso a cada 2 s). */
  typing(roomId: string): void;
  /** Troca a lista **completa** de membros (gera a RoomKey nova). `null` se deu certo. */
  changeMembers(roomId: string, members: PublicUser[]): Promise<string | null>;
  /** Exclui o grupo para todos (só o admin). `null` se deu certo. */
  removeRoom(roomId: string): Promise<string | null>;
  /**
   * A chave da chamada da versão **atual** da sala (HKDF da RoomKey), ou `null` se a sala não está
   * aberta e legível. Quem usa zera os bytes ao terminar.
   */
  callKey(roomId: string): Promise<{ keyVersion: number; key: Uint8Array<ArrayBuffer> } | null>;
  /** Busca a sala de novo (membros e chaves). `true` se ficou pronta para uso. */
  refreshRoom(roomId: string): Promise<boolean>;
  handleEvent(event: ServerWsEvent): Promise<void>;
  setConnected(up: boolean): void;
  /** Esquece tudo: salas, texto decifrado e RoomKeys (sair da conta ou bloquear o cofre). */
  lock(): void;
}
