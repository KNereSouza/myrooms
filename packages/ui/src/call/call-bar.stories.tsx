import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CallBar, CallStatus } from './call-bar';

const meta = {
  title: 'Chamada/Barra',
  component: CallBar,
  parameters: { layout: 'padded' },
  args: {
    status: 'connected',
    microphone: true,
    camera: false,
    screen: false,
    onMicrophone: fn(),
    onCamera: fn(),
    onScreen: fn(),
    onLeave: fn(),
    onRejoin: fn(),
  },
} satisfies Meta<typeof CallBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Só ícones; o desligado vem riscado. O texto do estado fica em `CallStatus` (abaixo). */
export const Connected: Story = {};

export const Connecting: Story = { args: { status: 'connecting' } };

export const CameraAndScreenOn: Story = { args: { camera: true, screen: true } };

/** Os botões ficam desligados até a conexão voltar; passou de 30 s, a chamada acaba. */
export const Reconnecting: Story = {
  args: { status: 'reconnecting' },
};

export const MicrophoneBlocked: Story = {
  args: {
    microphone: false,
  },
};

/** No iOS não há compartilhamento de tela na v0.1: o botão de tela não aparece. */
export const WithoutScreenSharing: Story = { args: { screenSupported: false } };

export const KeyRotated: Story = {
  args: {
    status: 'ended',
    canRejoin: true,
    onClose: fn(),
  },
};

export const RoomDeleted: Story = {
  args: { status: 'ended', canRejoin: false, onClose: fn() },
};

/** Com a conversa ao lado e a seta de voltar ao app (a chamada continua). */
export const WithChatAndBack: Story = { args: { onChat: fn(), onBack: fn(), chatOpen: true } };

export const StatusLines: StoryObj<typeof CallStatus> = {
  render: () => (
    <div className="flex flex-col gap-3">
      <CallStatus status="connected" />
      <CallStatus status="reconnecting" />
      <CallStatus
        status="connected"
        notice="microfone bloqueado. libere o acesso nas configurações do sistema e tente de novo."
      />
      <CallStatus status="ended" message="a chave da sala mudou. entre de novo." />
    </div>
  ),
};
