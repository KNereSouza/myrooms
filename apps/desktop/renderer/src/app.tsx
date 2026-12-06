import { SCREEN_SHARE_1080P60 } from '@myrooms/media-core';
import { Backdrop, Heading, TerminalLine } from '@myrooms/ui';
import { AccountCard, AuthGate } from './features/auth/index';
import { FriendsScreen } from './features/friends/index';

function Home() {
  return (
    <main className="relative flex min-h-screen flex-col items-center gap-10 px-6 py-12">
      <Backdrop variant="dots" />
      <div className="flex flex-col items-center gap-2">
        <Heading level={1} prefix={null}>
          myrooms
        </Heading>
        <TerminalLine>
          {`desktop scaffold // ${window.myrooms.platform} // screen share ${SCREEN_SHARE_1080P60.height}p${SCREEN_SHARE_1080P60.maxFramerate}`}
        </TerminalLine>
      </div>
      <FriendsScreen />
      <AccountCard />
    </main>
  );
}

/** Raiz do renderer: porta de entrada (intro + SSO + frase-senha) e depois a home. */
export function App() {
  return (
    <AuthGate>
      <Home />
    </AuthGate>
  );
}
