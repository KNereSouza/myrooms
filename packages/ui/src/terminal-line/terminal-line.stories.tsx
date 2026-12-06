import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from '../button/button';
import { TerminalLine } from './terminal-line';

const meta = {
  title: 'Feedback/TerminalLine',
  component: TerminalLine,
  args: { children: 'nenhuma sala ainda' },
  argTypes: { tone: { control: 'inline-radio', options: ['muted', 'fg', 'danger', 'ok'] } },
} satisfies Meta<typeof TerminalLine>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Muted: Story = {};

export const Danger: Story = {
  args: { tone: 'danger', role: 'alert', children: 'falha ao decifrar a mensagem' },
};

export const Ok: Story = { args: { tone: 'ok', children: 'e2ee verificado' } };

export const Shell: Story = { args: { prefix: '$', tone: 'fg', children: 'uptime' } };

/** Erros e confirmações nascem na cor e a mensagem é digitada rapidamente. */
export const Typed: Story = {
  render: function TypedStory() {
    const [run, setRun] = useState(0);
    return (
      <div className="flex flex-col gap-4">
        <TerminalLine key={`e${run}`} tone="danger" role="alert">
          este e-mail não foi convidado. peça acesso a um admin.
        </TerminalLine>
        <TerminalLine key={`o${run}`} tone="ok">
          ana@exemplo.com pode criar conta
        </TerminalLine>
        <div>
          <Button variant="link" onClick={() => setRun((n) => n + 1)}>
            repetir
          </Button>
        </div>
      </div>
    );
  },
};

/** `typing={false}` escreve tudo de uma vez. */
export const WithoutTyping: Story = {
  args: { tone: 'danger', typing: false, children: 'sem efeito de digitação' },
};

/** Linhas empilhadas precisam de respiro: use `gap-3` entre elas. */
export const Stacked: Story = {
  render: () => (
    <div className="flex flex-col gap-3">
      <TerminalLine>
        a frase-senha tranca sua chave privada. ela nunca sai do aparelho.
      </TerminalLine>
      <TerminalLine>sem ela não há como recuperar suas conversas. guarde-a bem.</TerminalLine>
    </div>
  ),
};
