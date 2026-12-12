import type { StorageService } from './storage-service';

/**
 * Apaga os objetos de uma sala excluída (spec `anexos.md`, item 23). Se o bucket falhar, **não**
 * lança: a sala já foi excluída e o `storage:sweep` limpa o que sobrar. O erro vai para o log.
 */
export function createRoomPurger(deps: {
  storage: Pick<StorageService, 'deletePrefix'>;
  logger: { error: (fields: object, message: string) => void };
}) {
  return async (roomId: string): Promise<void> => {
    try {
      await deps.storage.deletePrefix(`rooms/${roomId}/`);
    } catch (err) {
      deps.logger.error(
        { roomId, err },
        'falha ao apagar os anexos da sala excluída; o storage:sweep limpa depois',
      );
    }
  };
}
