import { describe, expect, it, vi } from 'vitest';
import { type SaveDeps, saveFile } from '../../../main/files/save-file';

function setup(
  over: { showSaveDialog?: SaveDeps['showSaveDialog']; writeFile?: SaveDeps['writeFile'] } = {},
) {
  return {
    downloadsDir: '/home/ana/Downloads',
    showSaveDialog: vi.fn<SaveDeps['showSaveDialog']>(
      over.showSaveDialog ??
        (() => Promise.resolve({ canceled: false, filePath: '/home/ana/Documentos/planta.pdf' })),
    ),
    writeFile: vi.fn<SaveDeps['writeFile']>(over.writeFile ?? (() => Promise.resolve())),
  };
}
const bytes = new Uint8Array([1, 2, 3]);

describe('saveFile (spec anexos 47): o diálogo do sistema decide onde gravar', () => {
  it('abre o diálogo em Downloads com o nome saneado e grava onde a pessoa escolheu', async () => {
    const deps = setup();

    expect(await saveFile(deps, { name: 'planta.pdf', bytes })).toBe('saved');

    expect(deps.showSaveDialog).toHaveBeenCalledWith({
      defaultPath: '/home/ana/Downloads/planta.pdf',
    });
    expect(deps.writeFile).toHaveBeenCalledWith('/home/ana/Documentos/planta.pdf', bytes);
  });

  it('o nome nunca escapa de Downloads, mesmo que o renderer mande um caminho', async () => {
    const deps = setup();

    await saveFile(deps, { name: '../../../etc/passwd', bytes });

    const defaultPath = deps.showSaveDialog.mock.calls[0]?.[0].defaultPath ?? '';
    expect(defaultPath.startsWith('/home/ana/Downloads/')).toBe(true);
    expect(defaultPath).not.toContain('..');
    expect(defaultPath.slice('/home/ana/Downloads/'.length)).not.toContain('/');
  });

  it('cancelou o diálogo: nada é gravado', async () => {
    const deps = setup({
      showSaveDialog: vi.fn(() =>
        Promise.resolve({ canceled: true, filePath: '/home/ana/Documentos/sobra.pdf' }),
      ),
    });

    expect(await saveFile(deps, { name: 'a.txt', bytes })).toBe('canceled');
    expect(deps.writeFile).not.toHaveBeenCalled();
  });

  it('diálogo sem caminho: trata como cancelado', async () => {
    const deps = setup({
      showSaveDialog: vi.fn(() => Promise.resolve({ canceled: false })),
    });

    expect(await saveFile(deps, { name: 'a.txt', bytes })).toBe('canceled');
    expect(deps.writeFile).not.toHaveBeenCalled();
  });

  it('erro ao gravar (disco cheio, sem permissão): "failed", sem lançar', async () => {
    const deps = setup({ writeFile: vi.fn(() => Promise.reject(new Error('ENOSPC'))) });

    expect(await saveFile(deps, { name: 'a.txt', bytes })).toBe('failed');
  });

  it.each([
    ['sem nome', { name: undefined, bytes }],
    ['nome que não é texto', { name: 5, bytes }],
    ['bytes que não são Uint8Array', { name: 'a.txt', bytes: 'texto' }],
    ['nada', undefined],
    ['null', null],
  ])('entrada inválida (%s): "failed" sem abrir o diálogo', async (_n, input) => {
    const deps = setup();

    expect(await saveFile(deps, input as never)).toBe('failed');
    expect(deps.showSaveDialog).not.toHaveBeenCalled();
  });
});
