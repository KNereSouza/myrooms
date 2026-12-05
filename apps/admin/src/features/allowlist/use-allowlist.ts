import type { AllowedEmail, CreateAllowedEmailInput } from '@myrooms/shared-types';
import { useCallback, useEffect, useState } from 'react';
import { ApiRequestError } from '../../shared/api/index';
import { fetchAllowlist, inviteEmail, removeEmail } from './allowlist-api';

/** Mensagem da marca para uma falha de API (o server já fala a língua da UI). */
function messageOf(error: unknown): string {
  return error instanceof ApiRequestError ? error.message : 'falha de conexão com o servidor';
}

/** Estado da allowlist: carrega, convida e remove, sempre recarregando a lista depois. */
export function useAllowlist() {
  const [entries, setEntries] = useState<AllowedEmail[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    try {
      setEntries(await fetchAllowlist());
      setError(null);
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  /** Retorna `null` em caso de sucesso, ou a mensagem de erro. */
  const run = async (action: () => Promise<unknown>): Promise<string | null> => {
    setBusy(true);
    try {
      await action();
      await reload();
      return null;
    } catch (e) {
      return messageOf(e);
    } finally {
      setBusy(false);
    }
  };

  return {
    entries,
    error,
    busy,
    invite: (input: CreateAllowedEmailInput) => run(() => inviteEmail(input)),
    remove: (id: string) => run(() => removeEmail(id)),
  };
}
