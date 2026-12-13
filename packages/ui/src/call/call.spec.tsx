import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CallBanner } from './call-banner';
import { CallBar, type CallBarProps } from './call-bar';
import { ParticipantGrid, type ParticipantItem } from './participant-grid';
import { ScreenSourcePicker } from './screen-source-picker';

const noop = vi.fn();
const bar = (over: Partial<CallBarProps> = {}) =>
  renderToStaticMarkup(
    <CallBar
      status="connected"
      microphone
      camera={false}
      screen={false}
      onMicrophone={noop}
      onCamera={noop}
      onScreen={noop}
      onLeave={noop}
      onRejoin={noop}
      {...over}
    />,
  );

/** Spec `chamadas.md`, itens 52 a 57: estado sempre em texto, botões nomeados e anúncios `aria-live`. */
describe('CallBar (52, 56, 57)', () => {
  it('52. controles com o estado no texto e aria-pressed; [sair] em perigo', () => {
    const html = bar();

    expect(html).toContain('[microfone ligado]');
    expect(html).toContain('[câmera desligada]');
    expect(html).toContain('[tela desligada]');
    expect(html).toContain('[sair]');
    expect(html).toMatch(/aria-pressed="true"[^>]*>\[microfone ligado\]/);
    expect(html).toMatch(/aria-pressed="false"[^>]*>\[câmera desligada\]/);
  });

  it('52. com a câmera e a tela ligadas o texto muda', () => {
    const html = bar({ camera: true, screen: true });

    expect(html).toContain('[câmera ligada]');
    expect(html).toContain('[tela compartilhando]');
  });

  it('56. o estado é anunciado: região role=status aria-live=polite', () => {
    const html = bar();

    expect(html).toMatch(
      /role="status"[^>]*aria-live="polite"|aria-live="polite"[^>]*role="status"/,
    );
    expect(html).toContain('&gt; em chamada');
  });

  it('57. sem compartilhamento de tela no aparelho: [tela] não aparece', () => {
    expect(bar({ screenSupported: false })).not.toContain('tela');
  });

  it('conectando: só o [sair]; reconectando: controles desligados com a mensagem', () => {
    const connecting = bar({ status: 'connecting' });
    const reconnecting = bar({ status: 'reconnecting', message: 'reconectando...' });

    expect(connecting).toContain('&gt; conectando...');
    expect(connecting).not.toContain('[microfone');
    expect(reconnecting).toContain('reconectando...');
    expect(reconnecting).toMatch(/disabled=""[^>]*>\[microfone ligado\]/);
  });

  it('fim da chamada: mensagem e [entrar de novo] só quando pode; sem controles', () => {
    const rejoin = bar({
      status: 'ended',
      message: 'a chave da sala mudou. entre de novo.',
      canRejoin: true,
    });
    const final = bar({ status: 'ended', message: 'o grupo foi excluído.', canRejoin: false });

    expect(rejoin).toContain('a chave da sala mudou. entre de novo.');
    expect(rejoin).toContain('[entrar de novo]');
    expect(rejoin).not.toContain('[sair]');
    expect(final).toContain('o grupo foi excluído.');
    expect(final).not.toContain('[entrar de novo]');
  });

  it('aviso passageiro aparece na região anunciada', () => {
    expect(bar({ notice: 'microfone bloqueado.' })).toContain('microfone bloqueado.');
  });
});

const person = (
  id: string,
  name: string,
  over: Partial<ParticipantItem> = {},
): ParticipantItem => ({
  id,
  name,
  self: false,
  statusText: 'microfone ligado · câmera desligada',
  speaking: false,
  keyless: false,
  ...over,
});

describe('ParticipantGrid (53)', () => {
  it('cada quadro tem nome, estados em texto; eu sou "você"; falando marcado em texto', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[
          person('me', 'Ana', { self: true }),
          person('bia', 'Bia', {
            speaking: true,
            statusText: 'microfone ligado · câmera desligada · falando',
          }),
        ]}
      />,
    );

    expect(html).toContain('Ana');
    expect(html).toContain('você');
    expect(html).toContain('Bia');
    expect(html).toContain('microfone ligado · câmera desligada · falando');
    expect(html).toContain('aria-label="participantes"');
  });

  it('quem fala ganha a borda fg no quadro; os outros ficam com border', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[person('a', 'Ana', { speaking: true }), person('b', 'Bia')]}
      />,
    );
    const withBorder = [...html.matchAll(/<li class="([^"]*)"/g)]
      .map((m) => m[1] ?? '')
      .filter((c) => c.includes('border p-3'));

    expect(withBorder).toHaveLength(2);
    expect(withBorder.filter((c) => c.includes('border-fg'))).toHaveLength(1);
    expect(withBorder.filter((c) => c.includes('border-border'))).toHaveLength(1);
  });

  it.each([
    [1, 'grid-cols-1'],
    [2, 'grid-cols-2'],
    [4, 'grid-cols-2'],
    [5, 'grid-cols-3'],
  ])('%s pessoas: %s', (count, cls) => {
    const list = Array.from({ length: count }, (_, i) => person(`p${i}`, `P${i}`));

    expect(renderToStaticMarkup(<ParticipantGrid participants={list} />)).toContain(cls);
  });

  it('a tela compartilhada fica em destaque, fora da grade', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[person('a', 'Ana'), person('b', 'Bia', { media: <p>tela da bia</p> })]}
        featuredId="b"
      />,
    );

    expect(html).toContain('data-featured="true"');
    expect(html.indexOf('Bia')).toBeLessThan(html.indexOf('Ana'));
    expect(html).toContain('tela da bia');
  });

  it('sem chave: o quadro mostra o texto e nunca a mídia', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[
          person('a', 'Ana', {
            keyless: true,
            statusText: 'sem chave',
            media: <p>video-a</p>,
          }),
        ]}
      />,
    );

    expect(html).toContain('sem chave');
    expect(html).not.toContain('video-a');
  });

  it('o vídeo, quando há, aparece no quadro', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid participants={[person('a', 'Ana', { media: <p>video-a</p> })]} />,
    );

    expect(html).toContain('video-a');
  });
});

describe('ParticipantGrid em modo palco (tela de chamada)', () => {
  const stage = (participants: ParticipantItem[], featuredId?: string) =>
    renderToStaticMarkup(
      <ParticipantGrid participants={participants} featuredId={featuredId} fill />,
    );

  it('ocupa a altura toda do espaço da chamada (grade que enche)', () => {
    const html = stage([person('a', 'Ana'), person('b', 'Bia')]);

    expect(html).toContain('data-layout="stage"');
    expect(html).toContain('h-full');
    expect(html).toContain('auto-rows-fr');
  });

  it('sem modo palco, nada disso aparece (a grade segue como antes)', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid participants={[person('a', 'Ana'), person('b', 'Bia')]} />,
    );

    expect(html).not.toContain('data-layout="stage"');
    expect(html).not.toContain('auto-rows-fr');
  });

  it('com destaque: a tela enche o espaço e os outros viram uma faixa rolável embaixo', () => {
    const html = stage([person('a', 'Ana'), person('b', 'Bia', { media: <p>tela</p> })], 'b');

    expect(html).toContain('data-featured="true"');
    expect(html).toContain('data-strip="true"');
    expect(html).toContain('overflow-x-auto');
    expect(html.indexOf('Bia')).toBeLessThan(html.indexOf('Ana'));
  });

  it('sem destaque não há faixa', () => {
    expect(stage([person('a', 'Ana')])).not.toContain('data-strip');
  });

  it('o vídeo do quadro ocupa o quadro (sem altura fixa pequena)', () => {
    const html = stage([person('a', 'Ana', { media: <p>câmera</p> })]);

    expect(html).toContain('câmera');
    expect(html).toContain('min-h-0 flex-1');
  });
});

describe('CallBanner (54)', () => {
  it('"em chamada · nomes" com [entrar]', () => {
    const html = renderToStaticMarkup(<CallBanner label="em chamada · Bia, Caio" onJoin={noop} />);

    expect(html).toContain('em chamada · Bia, Caio');
    expect(html).toContain('[entrar]');
  });

  it('desligado quando já se está em uma chamada', () => {
    const html = renderToStaticMarkup(
      <CallBanner label="em chamada · Bia" onJoin={noop} disabled />,
    );

    expect(html).toMatch(/disabled=""/);
  });
});

describe('ScreenSourcePicker (55)', () => {
  const sources = [
    { id: 's1', name: 'tela 1', kind: 'screen' as const, thumbnail: 'data:image/png;base64,AAAA' },
    {
      id: 'w1',
      name: 'figma — casa',
      kind: 'window' as const,
      thumbnail: 'data:image/png;base64,BBBB',
    },
  ];
  const picker = (over: object = {}) =>
    renderToStaticMarkup(
      <ScreenSourcePicker open sources={sources} onPick={noop} onCancel={noop} {...over} />,
    );

  it('lista com miniatura e nome em texto, e [cancelar]', () => {
    const html = picker();

    expect(html).toContain('tela 1');
    expect(html).toContain('figma — casa');
    expect(html).toContain('tela</');
    expect(html).toContain('janela</');
    expect(html).toContain('data:image/png;base64,AAAA');
    expect(html).toContain('[cancelar]');
  });

  it('a miniatura é decorativa (alt vazio): o nome em texto é o rótulo', () => {
    expect(picker()).toContain('alt=""');
  });

  it('sem fontes: avisa em texto', () => {
    expect(picker({ sources: [] })).toContain('nenhuma tela ou janela encontrada.');
  });

  it('carregando: avisa em texto', () => {
    expect(picker({ sources: [], loading: true })).toContain('procurando telas e janelas...');
  });
});
