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

/** Resultado de uma chamada à API feita pelo main: `status` nulo = sem rede; `code` = código do erro da API. */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number | null; code?: string };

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
  /** Conexão em tempo real (`/ws`), mantida pelo main com o cookie da sessão. */
  realtime: {
    start(): Promise<void>;
    stop(): Promise<void>;
    setPresence(status: import('@myrooms/shared-types').SettablePresence): Promise<void>;
    onEvent(cb: (event: import('@myrooms/shared-types').ServerWsEvent) => void): () => void;
    onConnection(cb: (up: boolean) => void): () => void;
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
  realtimeStart: 'realtime:start',
  realtimeStop: 'realtime:stop',
  realtimeSetPresence: 'realtime:set-presence',
  realtimeEvent: 'realtime:event',
  realtimeConnection: 'realtime:connection',
} as const;
