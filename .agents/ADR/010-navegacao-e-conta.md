# ADR 010: Navegação e Conta (barra lateral, abas e sessões)

- Status: aceita
- Data: 2026-12-06

## Contexto

Cada app era uma tela só (amigos e conta empilhados). Salas, chat, anexos e chamadas (Fases 2 a 4)
precisam de lugar para morar, e a conta precisa de sessões ativas, segurança da chave e preferências.
Spec: [`navegacao.md`](../specs/navegacao.md).

## Decisão

1. **Desktop:** barra lateral fixa à esquerda (amigos, salas, conta) e painel central, com
   `react-router` em `createHashRouter` (o app abre por `file://`). **Mobile:** abas embaixo (salas,
   amigos, conta) com React Navigation; Conta empilhada; chat e chamada entram depois como telas da
   raiz, por cima das abas.
2. **Destino de primeiro nível só entra com decisão explícita.** O resto é tela dentro de um destino
   ou sobreposição (tabela "Como as próximas features entram" na spec).
3. **Presença própria e "sem conexão em tempo real" pertencem ao shell**, não à tela de amigos: valem
   em qualquer destino.
4. **Sessões ativas** vêm de rotas próprias (`/api/account/sessions`), nunca do `listSessions` do
   Better Auth, que devolve o **token**. O IP é o de `request.ip` (respeita `TRUST_PROXY`); o
   `X-Forwarded-For` enviado pelo cliente não vale. Encerrar uma sessão (ou banir) fecha o WebSocket
   dela (`4401 SESSION_REVOKED`, `4403 BANNED`); o cliente vai ao login sem reconectar.
5. **Trocar a frase-senha** recifra só o cofre: a chave privada e a pública não mudam, então os
   envelopes das RoomKeys seguem válidos. O servidor troca só se o cofre atual ainda for o que o
   cliente viu (`409 VAULT_CHANGED` se outro aparelho trocou antes), com limite de 5 por minuto.
6. **Preferências ficam no aparelho** (`localStorage` no desktop, `AsyncStorage` no mobile): tema,
   reduzir animações, ausente automático (padrão 10 min). Notificações só entram com as salas.
7. **Ausente automático** só age sobre a escolha `online`; quem marcou `ausente` à mão nunca é
   alterado. Desktop mede a inatividade do **sistema** (`powerMonitor`); mobile, os toques e o
   `AppState`.
8. **Lógica de decisão mora no `@myrooms/client-core`** (destinos, rótulos de aparelho e IP, tempo
   relativo, stores, preferências, ausente automático, fluxo de troca de frase) e é testada ali. As
   telas dos apps só ligam stores ao design system.

## Consequências

- Mais um destino exige decisão registrada; a barra e as abas têm espaço para três.
- `react-native-screens`, `safe-area-context` e `async-storage` exigem rebuild nativo no mobile.
- O reset de identidade (esqueceu a frase-senha) segue **sem saída** e precisa de decisão antes da
  Fase 5 (N2 da spec).
- O `user-agent` é a única fonte do rótulo do aparelho: melhor esforço; app desconhecido aparece
  como "dispositivo desconhecido".
