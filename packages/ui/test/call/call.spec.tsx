import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CallBanner } from '../../src/call/call-banner';
import { CallBar, type CallBarProps, CallStatus } from '../../src/call/call-bar';
import { ParticipantGrid, type ParticipantItem } from '../../src/call/participant-grid';
import { ScreenSourcePicker } from '../../src/call/screen-source-picker';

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

/** O botão (com o `aria-label` dado) como um trecho de HTML, para conferir os atributos dele. */
const button = (html: string, label: string) =>
  new RegExp(`<button[^>]*aria-label="${label}"[^>]*>.*?</button>`).exec(html)?.[0] ?? '';

/** Spec `chamadas.md`, itens 81 e 82: controles só com ícones; o estado da conexão em texto, à parte. */
describe('CallBar (81)', () => {
  it('um botão por controle, com nome acessível, aria-pressed e título; sem texto visível', () => {
    const html = bar();

    for (const label of ['microfone', 'câmera', 'compartilhar a tela', 'sair da chamada']) {
      expect(html).toContain(`aria-label="${label}"`);
    }
    expect(button(html, 'microfone')).toContain('aria-pressed="true"');
    expect(button(html, 'microfone')).toContain('title="desligar o microfone"');
    expect(button(html, 'câmera')).toContain('aria-pressed="false"');
    expect(button(html, 'câmera')).toContain('title="ligar a câmera"');
    expect(button(html, 'compartilhar a tela')).toContain('title="compartilhar a tela"');
    expect(html).not.toMatch(/>\[?(microfone|câmera|tela|sair)/);
  });

  it('o ícone mostra o estado: riscado quando desligado', () => {
    const off = bar();
    const on = bar({ microphone: false, camera: true, screen: true });

    expect(button(off, 'câmera')).toContain('M4 4L20 20');
    expect(button(off, 'microfone')).not.toContain('M4 4L20 20');
    expect(button(on, 'microfone')).toContain('M4 4L20 20');
    expect(button(on, 'câmera')).not.toContain('M4 4L20 20');
    expect(button(on, 'compartilhar a tela')).toContain('aria-pressed="true"');
    expect(button(on, 'compartilhar a tela')).toContain('title="parar de compartilhar a tela"');
  });

  it('ligado: borda e texto fg; desligado: border e muted', () => {
    const html = bar({ camera: false });

    expect(button(html, 'microfone')).toContain('border-fg text-fg');
    expect(button(html, 'câmera')).toContain('border-border text-muted');
  });

  it('sair tem a borda de perigo', () => {
    expect(button(bar(), 'sair da chamada')).toContain('text-danger');
    expect(button(bar(), 'microfone')).not.toContain('text-danger');
  });

  it('o ícone é decorativo (aria-hidden)', () => {
    expect(button(bar(), 'microfone')).toContain('<svg aria-hidden="true"');
  });

  it('57. sem compartilhamento de tela no aparelho: o botão não aparece', () => {
    expect(bar({ screenSupported: false })).not.toContain('compartilhar a tela');
  });

  it('conectando: só o de sair; reconectando: controles desligados', () => {
    const connecting = bar({ status: 'connecting' });
    const reconnecting = bar({ status: 'reconnecting' });

    expect(connecting).not.toContain('aria-label="microfone"');
    expect(connecting).toContain('aria-label="sair da chamada"');
    expect(button(reconnecting, 'microfone')).toContain('disabled=""');
    expect(button(reconnecting, 'sair da chamada')).not.toContain('disabled=""');
  });

  it('o balão da conversa e a seta de voltar só existem quando o app os trata', () => {
    expect(bar()).not.toContain('aria-label="conversa"');
    expect(bar()).not.toContain('aria-label="voltar ao app"');

    const html = bar({ chatOpen: true, onChat: noop, onBack: noop });

    expect(button(html, 'conversa')).toContain('aria-pressed="true"');
    expect(button(html, 'conversa')).toContain('title="fechar a conversa"');
    expect(button(html, 'voltar ao app')).toContain('title="voltar ao app (a chamada continua)"');
    expect(button(bar({ chatOpen: false, onChat: noop }), 'conversa')).toContain(
      'title="abrir a conversa"',
    );
  });

  it('fim da chamada: sem controles; [entrar de novo] só quando pode e [fechar] quando há onde', () => {
    const rejoin = bar({ status: 'ended', canRejoin: true, onClose: noop });
    const final = bar({ status: 'ended', canRejoin: false });

    expect(rejoin).not.toContain('aria-label="microfone"');
    expect(rejoin).not.toContain('aria-label="sair da chamada"');
    expect(rejoin).toContain('[entrar de novo]');
    expect(rejoin).toContain('[fechar]');
    expect(final).not.toContain('[entrar de novo]');
    expect(final).not.toContain('[fechar]');
  });
});

describe('CallStatus (82, 56)', () => {
  const status = (over: Partial<Parameters<typeof CallStatus>[0]> = {}) =>
    renderToStaticMarkup(<CallStatus status="connected" {...over} />);

  it('56. o estado é anunciado: região role=status aria-live=polite', () => {
    expect(status()).toMatch(
      /role="status"[^>]*aria-live="polite"|aria-live="polite"[^>]*role="status"/,
    );
    expect(status()).toContain('&gt; em chamada');
    expect(status({ status: 'connecting' })).toContain('&gt; conectando...');
    expect(status({ status: 'reconnecting' })).toContain('&gt; reconectando...');
  });

  it('a mensagem fixa substitui a linha; o fim mostra o motivo ou o padrão', () => {
    expect(status({ message: 'reconectando...' })).toContain('reconectando...');
    expect(status({ status: 'ended', message: 'o grupo foi excluído.' })).toContain(
      'o grupo foi excluído.',
    );
    expect(status({ status: 'ended' })).toContain('&gt; a chamada acabou.');
  });

  it('aviso passageiro aparece na região anunciada', () => {
    expect(status({ notice: 'microfone bloqueado.' })).toContain('microfone bloqueado.');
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
  muted: false,
  ...over,
});

const tiles = (html: string) =>
  [...html.matchAll(/<li [^>]*data-tile="true"[^>]*>/g)].map((m) => m[0]);

describe('ParticipantGrid (53, 77 a 80)', () => {
  it('cada quadro tem o nome; eu sou "você"; o estado completo vai no nome acessível', () => {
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
    expect(html).toContain('aria-label="Bia: microfone ligado · câmera desligada · falando"');
    expect(html).toContain('aria-label="Ana (você): microfone ligado · câmera desligada"');
    expect(html).toContain('aria-label="participantes"');
  });

  it('77. os quadros são quadrados do lado pedido', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid participants={[person('a', 'Ana'), person('b', 'Bia')]} tileSize={240} />,
    );

    expect(tiles(html)).toHaveLength(2);
    for (const t of tiles(html)) {
      expect(t).toContain('width:240px');
      expect(t).toContain('height:240px');
    }
  });

  it('77. sem medida, o quadro segue 1:1 pela classe', () => {
    const html = renderToStaticMarkup(<ParticipantGrid participants={[person('a', 'Ana')]} />);

    expect(tiles(html)[0]).toContain('aspect-square');
    expect(tiles(html)[0]).not.toContain('style=');
  });

  it('78. os quadros ficam centralizados', () => {
    const html = renderToStaticMarkup(<ParticipantGrid participants={[person('a', 'Ana')]} />);

    expect(html).toContain('justify-center');
    expect(html).toContain('flex-wrap');
  });

  it('79. mostra "mudo" só para quem está sem microfone', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid participants={[person('a', 'Ana', { muted: true }), person('b', 'Bia')]} />,
    );

    expect(html.match(/>mudo</g)).toHaveLength(1);
    expect(
      renderToStaticMarkup(<ParticipantGrid participants={[person('b', 'Bia')]} />),
    ).not.toContain('mudo');
    expect(
      renderToStaticMarkup(
        <ParticipantGrid participants={[person('a', 'Ana', { muted: true })]} />,
      ),
    ).toContain('>mudo<');
  });

  it('quem fala ganha a borda fg no quadro; os outros ficam com border', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[person('a', 'Ana', { speaking: true }), person('b', 'Bia')]}
      />,
    );

    expect(tiles(html).filter((t) => t.includes('border-fg'))).toHaveLength(1);
    expect(tiles(html).filter((t) => t.includes('border-border'))).toHaveLength(1);
  });

  it('sem chave: o quadro mostra o texto e nunca a mídia', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[person('a', 'Ana', { keyless: true, media: <p>video-a</p> })]}
      />,
    );

    expect(html).toContain('sem chave');
    expect(html).not.toContain('video-a');
  });

  it('o vídeo, quando há, aparece no quadro; sem ele, o avatar', () => {
    const withVideo = renderToStaticMarkup(
      <ParticipantGrid participants={[person('a', 'Ana', { media: <p>video-a</p> })]} />,
    );
    const without = renderToStaticMarkup(<ParticipantGrid participants={[person('a', 'Ana')]} />);

    expect(withVideo).toContain('video-a');
    expect(without).not.toContain('video-a');
    expect(without).toContain('aria-hidden');
  });

  it('80. a tela compartilhada vira o palco; os outros, uma faixa de quadrados fixos', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[person('a', 'Ana'), person('b', 'Bia · tela', { media: <p>tela</p> })]}
        featuredId="b"
        tileSize={300}
      />,
    );

    expect(html).toContain('data-layout="stage"');
    expect(html).toContain('data-featured="true"');
    expect(html).toContain('data-strip="true"');
    expect(html.indexOf('Bia')).toBeLessThan(html.indexOf('Ana'));
    const strip = tiles(html).filter((t) => !t.includes('data-featured'));
    expect(strip).toHaveLength(1);
    expect(strip[0]).toContain('width:128px');
    expect(strip[0]).toContain('height:128px');
  });

  it('o palco da tela não usa o lado dos quadrados nem corta (a mídia ocupa o quadro todo)', () => {
    const html = renderToStaticMarkup(
      <ParticipantGrid
        participants={[person('b', 'Bia · tela', { media: <p>tela</p> })]}
        featuredId="b"
        tileSize={300}
      />,
    );

    expect(tiles(html)[0]).not.toContain('width:300px');
  });

  it('sem destaque não há palco nem faixa', () => {
    const html = renderToStaticMarkup(<ParticipantGrid participants={[person('a', 'Ana')]} />);

    expect(html).not.toContain('data-layout');
    expect(html).not.toContain('data-strip');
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
