import { authClient } from '../../shared/api/index';

export function LoginScreen() {
  const signIn = (provider: 'google' | 'github') =>
    authClient.signIn.social({ provider, callbackURL: window.location.origin });

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4">
      <h1 className="text-2xl font-semibold">myrooms · Admin</h1>
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded bg-zinc-800 px-4 py-2 hover:bg-zinc-700"
          onClick={() => void signIn('google')}
        >
          Entrar com Google
        </button>
        <button
          type="button"
          className="rounded bg-zinc-800 px-4 py-2 hover:bg-zinc-700"
          onClick={() => void signIn('github')}
        >
          Entrar com GitHub
        </button>
      </div>
    </main>
  );
}
