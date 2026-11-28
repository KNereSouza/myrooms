import { SCREEN_SHARE_1080P60 } from '@myrooms/media-core';

export function App() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2">
      <h1 className="text-3xl font-semibold">myrooms</h1>
      <p className="text-zinc-400">
        Desktop scaffold · {window.myrooms.platform} · screen share {SCREEN_SHARE_1080P60.height}p
        {SCREEN_SHARE_1080P60.maxFramerate}
      </p>
    </main>
  );
}
