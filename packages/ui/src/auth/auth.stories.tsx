import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import { AuthLayout } from './auth-layout';
import { LoginPanel } from './login-panel';
import { PassphraseSetupForm } from './passphrase-setup-form';
import { RegisterPanel } from './register-panel';
import { UnlockForm } from './unlock-form';

const meta = {
  title: 'Autenticação/Telas',
  component: AuthLayout,
  parameters: { layout: 'fullscreen' },
} satisfies Meta<typeof AuthLayout>;

export default meta;
type Story = StoryObj<typeof meta>;

// Substitutos das regras do @myrooms/crypto-core (o design system não conhece o domínio).
const validate = (passphrase: string, confirmation: string) => {
  if (passphrase.length < 12) {
    return 'a frase-senha precisa de pelo menos 12 caracteres';
  }
  if (passphrase !== confirmation) {
    return 'as frases-senha não conferem';
  }
  return null;
};
const SAMPLES = [
  'cadeira-nuvem-tropa-ferro-lince-poeira',
  'abacate-zumbido-acervo-lince-tropa-aclive',
];
let sample = 0;
const generate = () => SAMPLES[sample++ % SAMPLES.length] ?? '';
const copy = fn(() => Promise.resolve());
const setupProps = { onSubmit: fn(), validate, generate, copy, minLength: 12 };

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

/** Admin: só SSO, sem frase-senha (o painel não guarda chaves). */
export const RegisterAdmin: Story = {
  render: () => (
    <AuthLayout>
      <RegisterPanel onProvider={fn()} onBack={fn()} totalSteps={1} />
    </AuthLayout>
  ),
};

export const PassphraseSetup: Story = {
  render: () => (
    <AuthLayout>
      <PassphraseSetupForm {...setupProps} />
    </AuthLayout>
  ),
};

export const PassphraseSetupGenerating: Story = {
  render: () => (
    <AuthLayout>
      <PassphraseSetupForm {...setupProps} pending />
    </AuthLayout>
  ),
};

export const PassphraseSetupFailed: Story = {
  render: () => (
    <AuthLayout>
      <PassphraseSetupForm
        {...setupProps}
        error="não foi possível salvar suas chaves. tente de novo."
      />
    </AuthLayout>
  ),
};

export const Unlock: Story = {
  render: () => (
    <AuthLayout>
      <UnlockForm onSubmit={fn()} onSignOut={fn()} />
    </AuthLayout>
  ),
};

export const UnlockWrongPassphrase: Story = {
  render: () => (
    <AuthLayout>
      <UnlockForm onSubmit={fn()} onSignOut={fn()} error="frase-senha incorreta." />
    </AuthLayout>
  ),
};
