import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { CallBar } from './call-bar';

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

/** O estado é texto (`[microfone ligado]`), nunca só cor; a linha de cima é anunciada (`aria-live`). */
export const Connected: Story = {};

export const Connecting: Story = { args: { status: 'connecting' } };

export const CameraAndScreenOn: Story = { args: { camera: true, screen: true } };

/** Os botões ficam desligados até a conexão voltar; passou de 30 s, a chamada acaba. */
export const Reconnecting: Story = {
  args: { status: 'reconnecting', message: '> reconectando...' },
};

export const MicrophoneBlocked: Story = {
  args: {
    microphone: false,
    notice: 'microfone bloqueado. libere o acesso nas configurações do sistema e tente de novo.',
  },
};

/** No iOS não há compartilhamento de tela na v0.1: `[tela]` não aparece. */
export const WithoutScreenSharing: Story = { args: { screenSupported: false } };

export const KeyRotated: Story = {
  args: {
    status: 'ended',
    message: 'a chave da sala mudou. entre de novo.',
    canRejoin: true,
  },
};

export const RoomDeleted: Story = {
  args: { status: 'ended', message: 'o grupo foi excluído.', canRejoin: false },
};
