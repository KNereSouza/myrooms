import { describe, expect, it, vi } from 'vitest';
import {
  type BindableTrack,
  bindVideo,
} from '../../../../renderer/src/features/media-call/video-binding';

const track = () => ({ attach: vi.fn(), detach: vi.fn() }) satisfies BindableTrack;

/** Uma fonte controlável: `current` é a faixa que existe agora; `emit` avisa que algo mudou. */
function fakeSource() {
  const listeners = new Set<() => void>();
  const source = {
    current: undefined as BindableTrack | undefined,
    find: () => source.current,
    onChange: (cb: () => void) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    emit: () => {
      for (const cb of [...listeners]) {
        cb();
      }
    },
    count: () => listeners.size,
  };
  return source;
}

const element = {} as HTMLVideoElement;

/** A faixa de vídeo chega depois do quadro (a inscrição demora): o vídeo tem de ligar quando chegar. */
describe('bindVideo', () => {
  it('a faixa já existe: liga na hora', () => {
    const source = fakeSource();
    const t = track();
    source.current = t;

    bindVideo(element, source);

    expect(t.attach).toHaveBeenCalledWith(element);
  });

  it('a faixa chega depois: liga quando a fonte avisa', () => {
    const source = fakeSource();
    const t = track();
    bindVideo(element, source);
    expect(t.attach).not.toHaveBeenCalled();

    source.current = t;
    source.emit();

    expect(t.attach).toHaveBeenCalledTimes(1);
    expect(t.attach).toHaveBeenCalledWith(element);
  });

  it('o aviso repetido com a mesma faixa não liga de novo', () => {
    const source = fakeSource();
    const t = track();
    source.current = t;
    bindVideo(element, source);

    source.emit();
    source.emit();

    expect(t.attach).toHaveBeenCalledTimes(1);
    expect(t.detach).not.toHaveBeenCalled();
  });

  it('a faixa troca: solta a antiga e liga a nova', () => {
    const source = fakeSource();
    const a = track();
    const b = track();
    source.current = a;
    bindVideo(element, source);

    source.current = b;
    source.emit();

    expect(a.detach).toHaveBeenCalledWith(element);
    expect(b.attach).toHaveBeenCalledWith(element);
  });

  it('a faixa some: solta; e ligar de novo funciona', () => {
    const source = fakeSource();
    const a = track();
    source.current = a;
    bindVideo(element, source);

    source.current = undefined;
    source.emit();
    expect(a.detach).toHaveBeenCalledTimes(1);

    source.current = a;
    source.emit();
    expect(a.attach).toHaveBeenCalledTimes(2);
  });

  it('ao soltar: para de ouvir e desliga a faixa', () => {
    const source = fakeSource();
    const t = track();
    source.current = t;
    const stop = bindVideo(element, source);

    stop();

    expect(source.count()).toBe(0);
    expect(t.detach).toHaveBeenCalledWith(element);
    source.emit();
    expect(t.attach).toHaveBeenCalledTimes(1);
  });
});
