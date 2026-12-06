## O que muda

<!-- Uma ou duas frases. Fase e item do roadmap, se houver: "Fase 0 — admin: allowlist". -->

## Como testar

<!-- Passos para verificar à mão (um dispositivo por vez). -->

## Checklist

- [ ] `pnpm quality` passa (o CI confirma: jobs `quality` e `tests`)
- [ ] TDD: o teste de cada comportamento novo veio **antes** do código (spec em `.agents/specs/`)
- [ ] Rota/evento novo tem teste de integração para cada status do contrato
- [ ] Cobertura não caiu; se subiu, o piso do pacote subiu junto
- [ ] Rota nova ou alterada → `.agents/specs/api.md` atualizado
- [ ] Schema alterado → migration gerada (skill `add-db-migration`)
- [ ] UI só com o design system (`@myrooms/ui` / `@myrooms/ui-native`)
- [ ] Nada de texto claro de mensagens, chaves ou anexos no servidor (`security-e2ee.md`)
- [ ] Item marcado em `.agents/specs/v0.1-roadmap.md`
