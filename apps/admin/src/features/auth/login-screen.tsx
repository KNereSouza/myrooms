import { Button, Heading } from '@myrooms/ui';
import { authClient } from '../../shared/api/index';

export function LoginScreen() {
  const signIn = (provider: 'google' | 'github') =>
    authClient.signIn.social({ provider, callbackURL: window.location.origin });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6">
      <Heading level={1} prefix={null}>
        {'myrooms // admin'}
      </Heading>
      <div className="flex gap-3">
        <Button onClick={() => void signIn('google')}>entrar com google</Button>
        <Button onClick={() => void signIn('github')}>entrar com github</Button>
      </div>
    </main>
  );
}
