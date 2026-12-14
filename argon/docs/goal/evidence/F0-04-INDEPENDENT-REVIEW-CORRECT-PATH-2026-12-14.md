# Revisão independente F0.4 — corrected-path — 2026-12-14

- Revisor: Aristotle (agente independente; não autor da alteração)
- Escopo: recheck com diretório de trabalho explícito, evidência, JSON e checkpoint.
- Veredito: `PARTIAL — bloqueado para promoção do item completo`.

## Verificação

- `node:sqlite` padrão: `exit=0`, `durable=true`, WAL e transação válida.
- `better-sqlite3` padrão: `exit=0`, `durable=true`, WAL e `better-sqlite3.transaction`.
- Journal: `exit=0`, 15 casos, `allPass=true`, restauração byte-a-byte, árvores exatas, journal terminal, outbox reconciliado, pragmas e integrity checks válidos.
- `node:sqlite --no-sandbox`: `exit=0`.
- `better-sqlite3 --no-sandbox`: `exit=1`, sem stdout/stderr.
- Os dois JSONs foram parseados e `git diff --check` passou.

## Promoção permitida

A evidência permite promover somente o smoke padrão do `better-sqlite3`, agora reproduzido com o workdir correto. Não permite promover F0.4 inteiro: `better-sqlite3 --no-sandbox` continua falhando; rebuild/ABI, corpus ADR-005 completo, testes de power-loss/filesystem, matriz adversarial e integração com writer permanecem `NOT_TESTED`.

EVIDENCE: `npm exec -- electron better-sqlite3-main.mjs` (workdir `argon/spikes/f0-04-sqlite`) → exit 0, durable=true (`argon/docs/goal/evidence/F0-04-RECHECK-CORRECT-PATH-2026-12-14.log`)
EVIDENCE: parser JSON + `git diff --check` → PASS (`argon/docs/goal/checkpoints/F0-04.json`)
