import type { ApiResult, CallsApi, RoomsApi, StorageApi } from '@myrooms/client-core';

/** Contrato do IPC bridge exposto em `window.myrooms` pelo preload. */
export interface CaptureSource {
  id: string;
  name: string;
  displayId: string;
  thumbnailDataUrl: string;
  appIconDataUrl: string | null;
}

export interface GetSourcesOptions {
  types: Array<'screen' | 'window'>;
  thumbnailSize?: { width: number; height: number };
}

export type { ApiResult };

/** Resultado de salvar um anexo: gravou, a pessoa cancelou o diálogo ou deu erro ao gravar. */
export type SaveResult = 'saved' | 'canceled' | 'failed';

/** Usuário da sessão, como o main entrega ao renderer (ver `SessionUser` em `auth.ts`). */
export interface SessionUser {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: string | null;
  publicKey: string | null;
}

/** Erro de autenticação repassado pelo plugin (`onAuthError`). */
export interface AuthErrorContext {
  message?: string;
  status?: number;
  path?: string;
}

/**
 * Pontes de auth que o `setupRenderer()` do `@better-auth/electron` expõe em `window` (nomes e
 * formatos fixados pelo plugin; `provider` vai direto ao Google/GitHub).
 */
export interface AuthBridges {
  getUser(): Promise<SessionUser | null>;
  requestAuth(options: { provider: 'google' | 'github' }): Promise<void>;
  signOut(): Promise<void>;
  onAuthenticated(callback: (user: SessionUser) => void): () => void;
  onUserUpdated(callback: (user: SessionUser | null) => void): () => void;
  onAuthError(callback: (context: AuthErrorContext) => void): () => void;
}

export interface MyroomsBridge {
  readonly platform: string;
  users: {
    /** `GET /api/users/me` (perfil + cofre), com a sessão do main. */
    me(): Promise<ApiResult<import('@myrooms/shared-types').Me>>;
    /** `POST /api/users/me/keys`. O servidor valida o protocolo (`validateKeyUpload`). */
    uploadKeys(keys: import('@myrooms/shared-types').UploadKeysInput): Promise<ApiResult<null>>;
  };
  friends: {
    /** `GET /api/friends`: amigos (com presença), pedidos recebidos, enviados e bloqueados. */
    list(): Promise<ApiResult<import('@myrooms/shared-types').FriendsList | null>>;
    /** `POST /api/friends/requests` (201 pedido, 200 se os pedidos se cruzaram). */
    request(email: string): Promise<ApiResult<import('@myrooms/shared-types').Friendship | null>>;
    /** `PATCH /api/friends/:id`. `reject` devolve `data: null` (204). */
    respond(
      id: string,
      action: import('@myrooms/shared-types').RespondFriendRequestInput['action'],
    ): Promise<ApiResult<import('@myrooms/shared-types').Friendship | null>>;
    /** `DELETE /api/friends/:id`: desfaz, cancela o pedido ou desbloqueia. */
    remove(id: string): Promise<ApiResult<null>>;
  };
  /** `/api/rooms/*`: salas, histórico e leitura. Só envelopes e mensagens cifradas passam por aqui. */
  rooms: RoomsApi;
  /**
   * Anexos: pedir a URL assinada e trafegar o blob **cifrado** com o bucket. Tudo no main (cookie e
   * rede); o main só aceita URLs que ele mesmo recebeu do `presign`.
   */
  storage: StorageApi;
  /** `/api/calls/*`: token de entrada e quem está em chamada. Nada de mídia passa pelo main. */
  calls: CallsApi;
  files: {
    /** Abre o diálogo "salvar como" do sistema e grava onde a pessoa escolher. */
    save(file: { name: string; bytes: Uint8Array<ArrayBuffer> }): Promise<SaveResult>;
  };
  account: {
    /** `GET /api/account/sessions`: sessões ativas (a atual primeiro). Nunca traz token. */
    listSessions(): Promise<ApiResult<import('@myrooms/shared-types').AccountSession[] | null>>;
    /** `DELETE /api/account/sessions/:id` (409 se for a atual, 404 se não for sua). */
    revokeSession(id: string): Promise<ApiResult<null>>;
    /** `DELETE /api/account/sessions`: encerra todas as outras. */
    revokeOthers(): Promise<ApiResult<import('@myrooms/shared-types').RevokeOthersResult | null>>;
    /** `PUT /api/users/me/vault`: grava o cofre recifrado com a nova frase-senha. */
    changeVault(input: import('@myrooms/shared-types').ChangeVaultInput): Promise<ApiResult<null>>;
  };
  system: {
    /** Segundos desde a última atividade do usuário **no sistema** (teclado/mouse, em qualquer app). */
    idleSeconds(): Promise<number>;
  };
  /** Conexão em tempo real (`/ws`), mantida pelo main com o cookie da sessão. */
  realtime: {
    start(): Promise<void>;
    stop(): Promise<void>;
    setPresence(status: import('@myrooms/shared-types').SettablePresence): Promise<void>;
    /** Envia `message.send` ou `typing`. `false` se não há conexão aberta (nada foi enviado). */
    send(event: import('@myrooms/shared-types').ClientWsEvent): Promise<boolean>;
    onEvent(cb: (event: import('@myrooms/shared-types').ServerWsEvent) => void): () => void;
    onConnection(cb: (up: boolean) => void): () => void;
    /** O servidor encerrou de vez: sessão encerrada em outro aparelho ou conta banida. */
    onEnded(cb: (reason: 'session' | 'banned') => void): () => void;
  };
  media: {
    /** Lista telas/janelas via `desktopCapturer.getSources` (processo main). */
    getSources(options: GetSourcesOptions): Promise<CaptureSource[]>;
    /**
     * Define a fonte usada pelo próximo `navigator.mediaDevices.getDisplayMedia()`.
     * `withSystemAudio` captura o áudio do sistema (loopback) quando suportado.
     */
    selectSource(sourceId: string, withSystemAudio: boolean): Promise<void>;
  };
}

export const IPC = {
  getSources: 'media:get-sources',
  selectSource: 'media:select-source',
  usersMe: 'users:me',
  usersUploadKeys: 'users:upload-keys',
  friendsList: 'friends:list',
  friendsRequest: 'friends:request',
  friendsRespond: 'friends:respond',
  friendsRemove: 'friends:remove',
  roomsList: 'rooms:list',
  roomsOpen: 'rooms:open',
  roomsCreate: 'rooms:create',
  roomsChangeMembers: 'rooms:change-members',
  roomsMarkRead: 'rooms:mark-read',
  roomsRemove: 'rooms:remove',
  roomsHistory: 'rooms:history',
  storagePresign: 'storage:presign',
  storagePut: 'storage:put',
  storageGet: 'storage:get',
  filesSave: 'files:save',
  callsToken: 'calls:token',
  callsActive: 'calls:active',
  realtimeStart: 'realtime:start',
  realtimeStop: 'realtime:stop',
  realtimeSetPresence: 'realtime:set-presence',
  realtimeSend: 'realtime:send',
  realtimeEvent: 'realtime:event',
  realtimeConnection: 'realtime:connection',
  realtimeEnded: 'realtime:ended',
  accountSessions: 'account:sessions',
  accountRevokeSession: 'account:revoke-session',
  accountRevokeOthers: 'account:revoke-others',
  accountChangeVault: 'account:change-vault',
  systemIdleSeconds: 'system:idle-seconds',
} as const;
