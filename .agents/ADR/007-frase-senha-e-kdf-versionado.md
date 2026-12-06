# ADR 007 — Frase-senha, KDF versionado e gerador

- **Status:** Aceito
- **Data:** 2026-12-05
- **Substitui em parte:** [ADR 002](002-e2ee-key-management.md) (nome do segredo, mínimo e iterações)

## Contexto

O ADR 002 chamava o segredo que tranca a chave privada de "PIN mestre", com mínimo de 6 caracteres
e PBKDF2 com 310.000 iterações. O cofre (`encrypted_private_key` + `key_salt`) fica no servidor; se
o banco vazar, cada cofre pode ser atacado **offline**. Com 6 caracteres — e um nome que induz a
escolher 6 dígitos — esse ataque é barato. As iterações também não ficavam gravadas, então
aumentá-las quebraria os cofres existentes.

## Decisão

1. **Nome: frase-senha.** Em toda a UI e documentação. O código usa `passphrase`.
2. **Mínimo de 12 caracteres** (contados após NFKC, não em bytes) e recusa de frases triviais (só
   dígitos, um caractere repetido). Máximo de 128.
3. **Gerador em primeiro plano:** 6 palavras da lista em português do BIP-39 (2048 palavras, só a–z),
   sorteadas com `crypto.getRandomValues` sem viés (2048 = 2^11) — **66 bits** de entropia. Botão
   para copiar; no Android a cópia é marcada como sensível (`isSensitive`).
4. **PBKDF2-HMAC-SHA256 com 600.000 iterações** (recomendação atual da OWASP) para cofres novos.
5. **Parâmetros versionados:** coluna `users.key_params` no formato `pbkdf2-sha256$<iterações>`.
   Nulo = cofre anterior a este ADR (310.000). Isso permite subir o custo ou trocar de KDF
   (ex.: Argon2id) no futuro sem quebrar cofres antigos.
6. **Validação no servidor** (`POST /api/users/me/keys`), em duas camadas, as mesmas do cliente:
   Zod (`uploadKeysInputSchema`, formato) e `validateKeyUpload` do `@myrooms/crypto-core`
   (protocolo): chave pública P-256 válida em SPKI, salt de 16 a 64 bytes, **custo ≥ 600.000** e
   tamanho plausível do cofre. Um cliente modificado não consegue gravar um cofre fraco no custo.
7. **Desbloqueio em todo aparelho sem a chave em memória** (aparelho novo ou app reaberto): a chave
   privada nunca é persistida; o app busca o cofre em `GET /api/users/me` e o abre localmente.

## Exceção à regra "toda validação no servidor"

A **força da frase-senha** (tamanho, frases triviais) só pode ser conferida no cliente: por design
zero-knowledge a frase nunca sai do aparelho, e o servidor não tem como derivá-la do cofre. É a
única regra de validação que fica só no cliente. Mitigação: o custo do KDF, que é o que protege o
cofre contra ataque offline, **é** conferido no servidor.

## Consequências

- ✅ Cofres novos ~2× mais caros de atacar por tentativa, e frases geradas fora do alcance de força
  bruta.
- ✅ O custo pode evoluir sem migração de dados.
- ⚠️ Cofres criados antes (310.000, mínimo 6) continuam valendo. Re-trancar com os parâmetros novos
  exige um fluxo de "trocar frase-senha" (fora da Fase 0).
- ⚠️ Derivar a chave leva ~0,5 s a mais em aparelhos lentos, uma vez por desbloqueio.
