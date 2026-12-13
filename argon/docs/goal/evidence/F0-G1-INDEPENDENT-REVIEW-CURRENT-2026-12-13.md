# ARGON G1 — revisão independente consolidada atual

Data: 2026-12-13  
Revisor independente: Aristotle  
Estado auditado: worktrees locais F0.2–F0.8 e `argon/f0-continuation@b138491c4669a1dbd00d5d102e0952d031a7ad2b`; hashes reconciliados em 2026-12-13: F0.2 `0540f49`, F0.3 `118b6b7`, F0.4 `2f2f1af`, F0.5 `d505a0f`, F0.6 `ba1f8a6`, F0.7 `cf3d117`, F0.8 `b364a3d`.

## Veredito

**G1: BLOCKED / PARTIAL — não READY.**

Os ADRs ADR-000 e ADR-001..005 estão `ACEITO v2`. A remoção das rotas legadas e o checkpoint da continuação estão presentes e PASS. F0.2–F0.8 têm evidências locais e revisão independente, mas permanecem PARTIAL.

## Gaps que impedem G1

| Item | Resultado | Gaps reais |
|---|---|---|
| F0.2 | PARTIAL | M2/M3/M4/M5, WebContentsView, sandbox integrado e permission API Electron |
| F0.3 | PARTIAL | D:, matriz multiplataforma, symlink privilegiado, writer real e TOCTOU seguro do produto |
| F0.4 | PARTIAL | local: `CONFLICT` terminal, idempotência, blobs, árvore e check verdes; G-D1 rebuild/ABI, corpus ADR-005 completo, kills aleatórios, concorrência, energia/filesystems e desempenho |
| F0.5 | PARTIAL | local: digest imutável e `--init` com N1/N2/N3/N5 PASS; N4/N6/N8/N9, AppContainer/N7 e integração do runner ARGON |
| F0.6 | PARTIAL | streaming, cancelamento ativo, retomada, MCP autenticado e ações nativas |
| F0.7 | PARTIAL | IPC/processos reais, RSS completo, provider/Ollama, HMR/preview, disco e concorrência |
| F0.8 | PARTIAL | audit 0 e check local verde; Electron/ABI, CI remoto, licenças, matriz de providers e produção |

## Rechecks atuais

- F0.4: `F0-04-CI-RECHECK-2026-12-13.log`; `npm run check` exit 0 no worktree, revisão final independente registrada.
- F0.5: `F0-05-IMAGE-PIN-RECHECK-2026-12-13.log`; digest e `--init` confirmados, revisão documental reconciliada.
- F0.8: `F0-08-CI-AUDIT-RECHECK-2026-12-13.log`; audit 0 e `npm run check` exit 0, revisão final independente registrada.

## Correção de rastreabilidade

O worktree `spikes/f0-closure` resolve `argon/f0-continuation@b138491c4669a1dbd00d5d102e0952d031a7ad2b`; a ausência anteriormente reportada era um falso achado de localização. `F0-PRODUCT-REMOVAL.json` e seu checkpoint existem e registram PASS.

## Critério de fechamento

Executar os gaps técnicos no HEAD exato que será publicado, reconciliar cada `source_commit`, manter NOT_TESTED explícito quando a execução não for possível, executar CI remoto verde e obter revisão independente final do conjunto. Até isso, não marcar G1 READY, não iniciar F1 e não fazer push/merge sem autorização adicional.
