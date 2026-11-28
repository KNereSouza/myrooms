import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { AuthLayout } from './auth-layout';
import { LoginPanel } from './login-panel';
import { PinSetupForm } from './pin-setup-form';
import { RegisterPanel } from './register-panel';

const meta = {
  title: 'Autenticação/Telas',
  component: AuthLayout,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AuthLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

const validate = (pin: string, confirmation: string) => {
  if (pin.length < 6) {
    return 'o pin precisa de pelo menos 6 caracteres';
  }
  if (pin !== confirmation) {
    return 'os pins não conferem';
  }
  return null;
};

export const Login: Story = {
  render: () => (
    <AuthLayout>
      <LoginPanel onProvider={fn()} onCreateAccount={fn()} />
    </AuthLayout>
  ),
};

export const LoginPending: Story = {
  render: () => (
    <AuthLayout>
      <LoginPanel onProvider={fn()} onCreateAccount={fn()} pending="github" />
    </AuthLayout>
  ),
};

export const LoginNotInvited: Story = {
  render: () => (
    <AuthLayout>
      <LoginPanel
        onProvider={fn()}
        onCreateAccount={fn()}
        error="este e-mail não foi convidado. peça acesso a um admin."
      />
    </AuthLayout>
  ),
};

export const Register: Story = {
  render: () => (
    <AuthLayout>
      <RegisterPanel onProvider={fn()} onBack={fn()} />
    </AuthLayout>
  ),
};

/** Admin: só SSO, sem PIN (o painel não guarda chaves). */
export const RegisterAdmin: Story = {
  render: () => (
    <AuthLayout>
      <RegisterPanel onProvider={fn()} onBack={fn()} totalSteps={1} />
    </AuthLayout>
  ),
};

export const PinSetup: Story = {
  render: () => (
    <AuthLayout>
      <PinSetupForm onSubmit={fn()} validate={validate} />
    </AuthLayout>
  ),
};

export const PinSetupGenerating: Story = {
  render: () => (
    <AuthLayout>
      <PinSetupForm onSubmit={fn()} validate={validate} pending />
    </AuthLayout>
  ),
};

export const PinSetupFailed: Story = {
  render: () => (
    <AuthLayout>
      <PinSetupForm
        onSubmit={fn()}
        validate={validate}
        error="não foi possível salvar suas chaves. tente de novo."
      />
    </AuthLayout>
  ),
};
