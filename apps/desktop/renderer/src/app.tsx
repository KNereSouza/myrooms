import { SCREEN_SHARE_1080P60 } from '@myrooms/media-core';
import { Backdrop, Heading, TerminalLine } from '@myrooms/ui';
import { AuthGate } from './features/auth/index';

function Home() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center gap-2">
      <Backdrop variant="dots" />
      <Heading level={1} prefix={null}>
        myrooms
      </Heading>
      <TerminalLine>
        {`desktop scaffold // ${window.myrooms.platform} // screen share ${SCREEN_SHARE_1080P60.height}p${SCREEN_SHARE_1080P60.maxFramerate}`}
      </TerminalLine>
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
