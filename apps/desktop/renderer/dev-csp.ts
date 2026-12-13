/**
 * Só no `pnpm dev`: o LiveKit sobe num IP da rede (o celular precisa alcançá-lo), e a CSP de
 * produção só aceita `wss:`/`https:` e `localhost`. Acrescenta `http://*:*` e `ws://*:*` ao
 * `connect-src`. O build de produção não passa por aqui.
 */
export function allowLocalNetworkInDev(html: string): string {
  return html.replace(/connect-src ([^;"]+)/, 'connect-src $1 http://*:* ws://*:*');
}
