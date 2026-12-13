import type { Meta, StoryObj } from '@storybook/react-vite';
import { View } from 'react-native';
import { fn } from 'storybook/test';
import { spacing } from '../foundations/theme';
import { CallBanner } from './call-banner';
import { CallBar, CallStatus } from './call-bar';
import { ParticipantGrid, type ParticipantItem } from './participant-grid';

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
    muted: false,
    keyless: false,
  },
  {
    id: 'u2',
    name: 'Bia',
    self: false,
    statusText: 'microfone ligado · câmera desligada · falando',
    speaking: true,
    muted: false,
    keyless: false,
  },
  {
    id: 'u3',
    name: 'Caio',
    self: false,
    statusText: 'sem chave: não dá para ver nem ouvir',
    speaking: false,
    muted: true,
    keyless: true,
  },
];

export const Conectada: Story = {
  render: () => (
    <>
      <CallStatus status="connected" />
      <View style={{ height: 420 }}>
        <ParticipantGrid participants={people} tileSize={150} />
      </View>
      <CallBar
        status="connected"
        microphone
        camera={false}
        screen={false}
        onChat={fn()}
        {...handlers}
      />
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
      canRejoin
      onClose={fn()}
      microphone={false}
      camera={false}
      screen={false}
      {...handlers}
    />
  ),
};

export const TelaEmDestaque: Story = {
  render: () => (
    <View style={{ height: 520 }}>
      <ParticipantGrid participants={people} featuredId="u2" />
    </View>
  ),
};

export const Faixa: Story = {
  render: () => <CallBanner label="em chamada · Bia, Caio" onJoin={fn()} />,
};
