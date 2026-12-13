/**
 * Só no `pnpm dev`: o LiveKit sobe num IP da rede (o celular precisa alcançá-lo), e a CSP de
 * produção só aceita `wss:`/`https:` e `localhost`. Acrescenta ao `connect-src` **só** o endereço do
 * LiveKit (`ws` e `http`, ou `wss` e `https`), lido do `.env`. O build de produção não passa por aqui.
 */
export function allowLiveKitInDev(html: string, liveKitUrl: string | undefined): string {
  if (!liveKitUrl) {
    return html;
  }
  let url: URL;
  try {
    url = new URL(liveKitUrl);
  } catch {
    return html;
  }
  const secure = url.protocol === 'wss:' || url.protocol === 'https:';
  const origins = secure
    ? [`wss://${url.host}`, `https://${url.host}`]
    : [`ws://${url.host}`, `http://${url.host}`];
  return html.replace(/connect-src ([^;"]+)/, `connect-src $1 ${origins.join(' ')}`);
}
