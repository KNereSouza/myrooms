import type { Meta, StoryObj } from '@storybook/react-vite';
import { ParticipantGrid, type ParticipantItem } from './participant-grid';

const person = (n: number, name: string, over: Partial<ParticipantItem> = {}): ParticipantItem => ({
  id: `3f2b8c1e-9a4d-4f7e-8b21-6c0d5e9a1f${String(n).padStart(2, '0')}`,
  name,
  self: false,
  statusText: 'microfone ligado · câmera desligada',
  speaking: false,
  keyless: false,
  muted: false,
  ...over,
});

const ana = person(1, 'Ana', { self: true });
const bia = person(2, 'Bia', {
  speaking: true,
  statusText: 'microfone ligado · câmera desligada · falando',
});
const caio = person(3, 'Caio', {
  muted: true,
  statusText: 'microfone desligado · câmera desligada',
});
const duda = person(4, 'Duda', { statusText: 'microfone ligado · câmera ligada' });
const edu = person(5, 'Edu');
const fabi = person(6, 'Fabi');

const meta = {
  title: 'Chamada/Grade de participantes',
  component: ParticipantGrid,
  parameters: { layout: 'padded' },
  args: { participants: [ana] },
} satisfies Meta<typeof ParticipantGrid>;

export default meta;
type Story = StoryObj<typeof meta>;

export const One: Story = {};
export const Two: Story = { args: { participants: [ana, bia] } };
export const ThreeToFour: Story = { args: { participants: [ana, bia, caio, duda] } };
export const FiveOrMore: Story = { args: { participants: [ana, bia, caio, duda, edu, fabi] } };

/** Quem fala ganha a borda `fg`; `falando` também aparece em texto. */
export const Speaking: Story = { args: { participants: [ana, bia, caio] } };

/** Sem a chave desta pessoa: texto no lugar da imagem, sem som; a chamada segue. */
export const WithoutKey: Story = {
  args: {
    participants: [ana, { ...bia, keyless: true, speaking: false, statusText: 'sem chave' }],
  },
};

const area = (story: Story['args']): Story => ({
  args: story ?? {},
  parameters: { layout: 'fullscreen' },
  decorators: [
    (Render) => (
      <div style={{ height: '80vh', padding: 16 }}>
        <Render />
      </div>
    ),
  ],
});

/** Quadrados 1:1 com o lado que o app calcula (`fitSquares`); aqui, 320 px. */
export const SquaresTwo: Story = area({ tileSize: 320, participants: [ana, bia] });

/** Palco com tela compartilhada: a tela enche o espaço; os outros, quadrados de 128 px embaixo. */
export const StageScreenSharing: Story = area({
  featuredId: duda.id,
  participants: [
    ana,
    bia,
    caio,
    { ...duda, statusText: 'microfone ligado · câmera desligada · compartilhando a tela' },
  ],
});
