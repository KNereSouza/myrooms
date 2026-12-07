import { deviceLabel, ipLabel, relativeTime } from '@myrooms/client-core';
import { SessionsList } from '@myrooms/ui';
import { useEffect } from 'react';
import { useStore } from 'zustand';
import { useServices } from '../../shared/services/index';

/** Sessões ativas da conta (aparelhos e IPs), com encerrar uma ou todas as outras. */
export function SessionsSection() {
  const { sessions: store } = useServices();
  const state = useStore(store);

  useEffect(() => {
    void store.getState().load();
  }, [store]);

  const now = new Date();
  return (
    <SessionsList
      loaded={state.loaded}
      error={state.error}
      sessions={state.sessions.map((s) => ({
        id: s.id,
        current: s.current,
        device: deviceLabel(s.userAgent),
        ip: ipLabel(s.ipAddress),
        lastSeen: relativeTime(s.lastSeenAt, now),
      }))}
      onRevoke={state.revoke}
      onRevokeOthers={state.revokeOthers}
    />
  );
}
