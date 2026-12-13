import { describe, expect, it, vi } from 'vitest';
import {
  chooseFile,
  type FilePorts,
  loadOutgoing,
  shareDownload,
} from '../../../src/features/rooms/attachment-files';

const MB = 1024 * 1024;

function ports(over: Partial<FilePorts> = {}): FilePorts {
  return {
    pick: vi.fn(() => Promise.resolve(null)),
    read: vi.fn(() => Promise.resolve(new Uint8Array([1, 2, 3]))),
    write: vi.fn((name: string) => Promise.resolve(`file:///cache/${name}`)),
    share: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve()),
    ...over,
  };
}

const picked = { name: 'planta.pdf', mime: 'application/pdf', size: 3, uri: 'file:///cache/p.pdf' };

describe('chooseFile (itens 45 e 46: o limite vale antes de ler o arquivo)', () => {
  it('cancelar não escolhe nada e não dá erro', async () => {
    expect(await chooseFile(ports())).toEqual({ file: null, error: null });
  });

  it('devolve o arquivo escolhido, sem lê-lo', async () => {
    const p = ports({ pick: vi.fn(() => Promise.resolve(picked)) });
    expect(await chooseFile(p)).toEqual({ file: picked, error: null });
    expect(p.read).not.toHaveBeenCalled();
  });

  it('acima de 100 MB: diz o motivo e apaga a cópia do cache, sem ler', async () => {
    const big = { ...picked, size: 100 * MB + 1 };
    const p = ports({ pick: vi.fn(() => Promise.resolve(big)) });
    expect(await chooseFile(p)).toEqual({
      file: null,
      error: 'arquivo grande demais (máx. 100 MB).',
    });
    expect(p.remove).toHaveBeenCalledWith(big.uri);
    expect(p.read).not.toHaveBeenCalled();
  });

  it('exatamente 100 MB passa', async () => {
    const edge = { ...picked, size: 100 * MB };
    expect((await chooseFile(ports({ pick: vi.fn(() => Promise.resolve(edge)) }))).file).toEqual(
      edge,
    );
  });

  it('o seletor que falha vira erro em texto (nunca lança)', async () => {
    const p = ports({
      pick: vi.fn(() => Promise.reject(new Error('boom'))),
    });
    expect(await chooseFile(p)).toEqual({ file: null, error: 'não deu para abrir o arquivo.' });
  });
});

describe('loadOutgoing (lê os bytes e some com a cópia do cache)', () => {
  it('devolve nome, tipo e bytes, e apaga a cópia', async () => {
    const p = ports();
    expect(await loadOutgoing(p, picked)).toEqual({
      name: 'planta.pdf',
      mime: 'application/pdf',
      bytes: new Uint8Array([1, 2, 3]),
    });
    expect(p.remove).toHaveBeenCalledWith(picked.uri);
  });

  it('sem tipo, usa application/octet-stream', async () => {
    const out = await loadOutgoing(ports(), { ...picked, mime: '' });
    expect(out?.mime).toBe('application/octet-stream');
  });

  it('erro de leitura: devolve null e apaga a cópia mesmo assim', async () => {
    const p = ports({
      read: vi.fn(() => Promise.reject(new Error('io'))),
    });
    expect(await loadOutgoing(p, picked)).toBeNull();
    expect(p.remove).toHaveBeenCalledWith(picked.uri);
  });
});

describe('shareDownload (item 48: o arquivo claro não fica no cache)', () => {
  const file = { name: 'a.pdf', mime: 'application/pdf', bytes: new Uint8Array([9]) };

  it('grava no cache, abre a folha de compartilhar e apaga o arquivo', async () => {
    const p = ports();
    expect(await shareDownload(p, file)).toBe('shared');
    expect(p.write).toHaveBeenCalledWith('a.pdf', file.bytes);
    expect(p.share).toHaveBeenCalledWith('file:///cache/a.pdf', 'application/pdf');
    expect(p.remove).toHaveBeenCalledWith('file:///cache/a.pdf');
  });

  it('o nome é saneado antes de ir para o disco', async () => {
    const p = ports();
    await shareDownload(p, { ...file, name: '../../etc/passwd' });
    const written = (p.write as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as string;
    expect(written).not.toMatch(/[\\/]|\.\./);
  });

  it('a folha falhou: retorna failed e apaga o arquivo mesmo assim', async () => {
    const p = ports({
      share: vi.fn(() => Promise.reject(new Error('x'))),
    });
    expect(await shareDownload(p, file)).toBe('failed');
    expect(p.remove).toHaveBeenCalledWith('file:///cache/a.pdf');
  });

  it('a gravação falhou: retorna failed e não tenta compartilhar', async () => {
    const p = ports({
      write: vi.fn(() => Promise.reject(new Error('disco cheio'))),
    });
    expect(await shareDownload(p, file)).toBe('failed');
    expect(p.share).not.toHaveBeenCalled();
  });

  it('apagar falhando não derruba o resultado', async () => {
    const p = ports({
      remove: vi.fn(() => Promise.reject(new Error('x'))),
    });
    expect(await shareDownload(p, file)).toBe('shared');
  });
});
