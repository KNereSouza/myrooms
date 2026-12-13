# ADR 014: Ícones nos controles da chamada (conjunto próprio em SVG)

- Status: aceita
- Data: 2026-12-13

## Contexto

O design system manda "ASCII primeiro; biblioteca de ícones só se a marca não der conta, e com ADR".
No primeiro teste real da chamada, os controles com texto (`[microfone desligado]`, `[tela
compartilhando]`…) ocupavam a tela e eram difíceis de ler e de tocar. O desenho do estado (ligado,
desligado) precisa de um símbolo que se entenda de relance. Spec: [`chamadas.md`](../specs/chamadas.md),
itens 77 a 92.

## Decisão

1. **Sem biblioteca de ícones.** Um conjunto pequeno e **nosso** (microfone, câmera, tela, sair,
   conversa, voltar, fechar, tela cheia e as versões riscadas), como caminhos SVG de 24x24 com traço
   de 1,5 e `currentColor`, em `@myrooms/design-tokens` (`callIcons`), usado pelo web (`<svg>`) e pelo
   celular (`react-native-svg`, módulo do Expo).
2. **O ícone mostra o estado** (riscado = desligado). O significado não depende de cor: cada botão
   tem nome acessível com o verbo (`desligar o microfone`), `aria-pressed` e, no web, `title`. O estado
   da conexão e os avisos continuam em **texto** numa linha própria.
3. A cor semântica (`danger`) só em borda e traço do ícone de sair, que também tem nome acessível.
4. Os botões de texto `[ ]` continuam valendo para as ações raras (`[entrar de novo]`, `[fechar]`).

## Consequências

- `react-native-svg` entra no celular (build nativo novo, junto de `expo-screen-orientation`).
- Qualquer ícone novo passa por `callIcons` (ou um conjunto irmão) e por teste de forma.
