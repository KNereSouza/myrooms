import type { AccountSession, RevokeOthersResult } from '@myrooms/shared-types';
import { HttpError } from '../../shared/http/index';
import type { AccountStore, SessionRecord } from './account-store';

export interface AccountServiceDeps {
  store: AccountStore;
  /** Avisado depois de apagar sessões (o gateway fecha os sockets delas). */
  onRevoked?: (userId: string, sessionIds: string[]) => void;
  now?: () => Date;
}

export interface AccountService {
  listSessions(userId: string, currentId: string): Promise<AccountSession[]>;
  revokeSession(userId: string, currentId: string, id: string): Promise<void>;
  revokeOthers(userId: string, currentId: string): Promise<RevokeOthersResult>;
}

const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

/** IPv4 mapeado em IPv6 (`::ffff:1.2.3.4`) vira `1.2.3.4`; vazio vira `null`. */
export function normalizeIp(ip: string | null | undefined): string | null {
  const value = ip?.trim();
  if (!value) {
    return null;
  }
  return IPV4_MAPPED.exec(value)?.[1] ?? value;
}

function toSession(record: SessionRecord, currentId: string): AccountSession {
  return {
    id: record.id,
    current: record.id === currentId,
    ipAddress: normalizeIp(record.ipAddress),
    userAgent: record.userAgent,
    createdAt: record.createdAt.toISOString(),
    lastSeenAt: record.lastSeenAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
  };
}

export function createAccountService(deps: AccountServiceDeps): AccountService {
  const now = deps.now ?? (() => new Date());
  return {
    async listSessions(userId, currentId) {
      const records = await deps.store.listActive(userId, now());
      // A atual primeiro; o resto por último uso (a consulta já vem ordenada, e a ordenação é estável).
      const sessions = records.map((r) => toSession(r, currentId));
      return [...sessions.filter((s) => s.current), ...sessions.filter((s) => !s.current)];
    },
    async revokeSession(userId, currentId, id) {
      // 404 igual para "não existe", "é de outra pessoa" e "mal formada": não revela nada.
      if (!(await deps.store.findOwned(userId, id))) {
        throw new HttpError(404, 'NOT_FOUND');
      }
      if (id === currentId) {
        throw new HttpError(409, 'CANNOT_REVOKE_CURRENT', 'para sair deste aparelho, use sair');
      }
      await deps.store.remove(id);
      deps.onRevoked?.(userId, [id]);
    },
    async revokeOthers(userId, currentId) {
      const ids = await deps.store.removeOthers(userId, currentId);
      if (ids.length > 0) {
        deps.onRevoked?.(userId, ids);
      }
      return { revoked: ids.length };
    },
  };
}
