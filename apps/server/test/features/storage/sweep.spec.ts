import { describe, expect, it, vi } from 'vitest';
import { parseSweepArgs, sweepOrphans } from '../../../src/features/storage/sweep';

describe('parseSweepArgs', () => {
  it('sem argumentos: apaga de verdade, com o prazo padrão', () => {
    expect(parseSweepArgs([], 24)).toEqual({ dryRun: false, olderThanHours: 24 });
  });

  it('--dry-run só lista', () => {
    expect(parseSweepArgs(['--dry-run'], 24)).toEqual({ dryRun: true, olderThanHours: 24 });
  });

  it.each([
    [['--hours=48'], 48],
    [['--hours', '48'], 48],
  ])('o prazo vem de --hours (%j)', (argv, hours) => {
    expect(parseSweepArgs(argv, 24).olderThanHours).toBe(hours);
  });

  it.each([
    [['--hours=1'], /pelo menos 2/],
    [['--hours=0'], /pelo menos 2/],
    [['--hours=abc'], /número/],
    [['--hours'], /número/],
    [['--hours='], /número/],
    [['--hours=2.5'], /número/],
    [['--apagar-tudo'], /desconhecido/],
  ])('recusa %j', (argv, message) => {
    expect(() => parseSweepArgs(argv, 24)).toThrow(message);
  });
});

describe('sweepOrphans: a falha do bucket não passa em silêncio', () => {
  it('erro ao apagar um lote lança (nada de contar como apagado)', async () => {
    const storage = {
      async *listObjects() {
        await Promise.resolve();
        yield { key: 'rooms/a/b', size: 1, lastModified: new Date(0) };
      },
      deleteObjects: vi.fn(() => Promise.reject(new Error('bucket fora do ar'))),
    };

    await expect(
      sweepOrphans(
        { storage, referenced: () => Promise.resolve([]) },
        { olderThanHours: 24, dryRun: false },
      ),
    ).rejects.toThrow('bucket fora do ar');
  });
});
