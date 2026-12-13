import type { Meta, StoryObj } from '@storybook/react-vite';
import { View } from 'react-native';
import { fn } from 'storybook/test';
import { CallBanner } from './call-banner';
import { CallBar } from './call-bar';
import { ParticipantGrid, type ParticipantItem } from './participant-grid';
import { spacing } from './theme';

const meta = {
  title: 'Chamada',
  decorators: [
    (Story) => (
      <View style={{ flex: 1, padding: spacing[6], gap: spacing[6], justifyContent: 'center' }}>
        <Story />
      </View>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const handlers = {
  onMicrophone: fn(),
  onCamera: fn(),
  onScreen: fn(),
  onLeave: fn(),
  onRejoin: fn(),
};

const people: ParticipantItem[] = [
  {
    id: 'u1',
    name: 'Ana',
    self: true,
    statusText: 'microfone ligado · câmera desligada',
    speaking: false,
    keyless: false,
  },
  {
    id: 'u2',
    name: 'Bia',
    self: false,
    statusText: 'microfone ligado · câmera desligada · falando',
    speaking: true,
    keyless: false,
  },
  {
    id: 'u3',
    name: 'Caio',
    self: false,
    statusText: 'sem chave: não dá para ver nem ouvir',
    speaking: false,
    keyless: true,
  },
];

export const Conectada: Story = {
  render: () => (
    <>
      <CallBar status="connected" microphone camera={false} screen={false} {...handlers} />
      <ParticipantGrid participants={people} />
    </>
  ),
};

export const SemTelaNoIos: Story = {
  render: () => (
    <CallBar
      status="connected"
      microphone
      camera
      screen={false}
      screenSupported={false}
      {...handlers}
    />
  ),
};

export const Reconectando: Story = {
  render: () => (
    <CallBar status="reconnecting" microphone camera={false} screen={false} {...handlers} />
  ),
};

export const Encerrada: Story = {
  render: () => (
    <CallBar
      status="ended"
      message="a chave da sala mudou. a chamada foi encerrada."
      canRejoin
      microphone={false}
      camera={false}
      screen={false}
      {...handlers}
    />
  ),
};

export const TelaEmDestaque: Story = {
  render: () => <ParticipantGrid participants={people} featuredId="u2" />,
};

export const Faixa: Story = {
  render: () => <CallBanner label="em chamada · Bia, Caio" onJoin={fn()} />,
};

/** Tela de chamada (modo palco): a grade enche a altura; a tela compartilhada fica com o espaço e os outros numa faixa. */
export const Palco: Story = {
  render: () => (
    <View style={{ height: 520 }}>
      <ParticipantGrid participants={people} fill />
    </View>
  ),
};

export const PalcoComTela: Story = {
  render: () => (
    <View style={{ height: 520 }}>
      <ParticipantGrid participants={people} featuredId="u2" fill />
    </View>
  ),
};
