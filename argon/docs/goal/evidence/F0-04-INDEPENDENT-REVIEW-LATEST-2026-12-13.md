# Revisão independente F0.4 — 2026-12-13

- Revisor: Aristotle (agente independente; não autor da alteração)
- Escopo: harness journal, smoke Electron SQLite, logs detalhados e rastreabilidade.
- Veredito: `PARTIAL — bloqueado para promoção`.

## Recheck atual revisado

Após a revisão inicial, o recheck atual foi reconciliado: o resumo histórico foi marcado como não autoritativo, `better_sqlite3_electron_packaged_smoke` passou a `HISTORICAL_PASS_NOT_REPRODUCED_CURRENTLY`, e a frase ambígua do bloqueio foi removida.

- `node:sqlite` padrão: PASS.
- `better-sqlite3` padrão: FAIL com utility sem stdout/stderr.
- journal: PASS, 15/15.
- ambos os comandos `--no-sandbox`: FAIL com utility sem saída.

O estado final continua `PARTIAL`; nenhum binding é promovido a PASS com base na evidência histórica não reproduzida.

## Resultado

O harness usa `node:sqlite`, WAL e `synchronous=FULL`; o log detalhado registra três falhas × cinco repetições, `allPass=true`, restauração byte-a-byte, journal terminal, outbox reconciliado e integrity checks. O smoke better-sqlite3 empacotado registra `durable=true` e exit 0. O smoke node:sqlite sem sandbox retorna exit 1; o follow-up separado com `--no-sandbox` passa.

Os commits de código são `ae87291`/`35d98e6` para o journal e `b951fa3` para better-sqlite3; os metadados foram alinhados a esses commits, não aos commits meramente documentais.

Follow-up executado após a revisão: cinco repetições com `electron --no-sandbox sqlite-main.mjs` passaram; uma repetição sem `--no-sandbox` também passou. Isso reduz, mas não elimina, a discrepância do log anterior; a causa da falha histórica continua sem diagnóstico reproduzível.

## Follow-up de diagnóstico do utility process

O harness foi instrumentado para registrar `exit`, stdout e stderr quando o utility termina sem JSON. Em nova amostra de cinco execuções sem `--no-sandbox`, quatro passaram e uma falhou: o utility terminou com `code=0`, `stdout=<empty>` e `stderr=<empty>`, levando o pai a retornar `exit=1`. O modo sandbox e o smoke `better-sqlite3` passaram.

Evidência: `argon/docs/goal/evidence/F0-04-UTILITY-DIAGNOSTIC-2026-12-13.log`. A causa interna do encerramento vazio permanece não identificada; F0.4 continua `PARTIAL`.

## Limitações

Rebuild-from-source/ABI, matriz completa ADR-005, kills aleatórios, writer adversarial, ENOSPC/EPERM, power-loss/filesystem, concorrência externa, benchmarks e integração do writer nativo permanecem `NOT_TESTED`. A incompatibilidade node:sqlite sem `--no-sandbox` permanece risco aberto.

## Checagens

Parser Node dos quatro JSONs -> PASS; `git diff --check` -> sem erro. Nenhum push, merge ou rebase foi executado.
