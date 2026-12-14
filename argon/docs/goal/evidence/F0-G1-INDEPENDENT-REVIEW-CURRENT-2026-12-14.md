# Revisão independente consolidada F0/G1 — 2026-12-14

- Revisor: Aristotle
- Escopo: F0.2–F0.8, branches atuais, PRs #15/#16/#17, evidências e checkpoints
- Veredito: `G1 BLOCKED / NOT_READY`

## Matriz

| Item | Estado | Limite que impede PASS |
|---|---|---|
| F0.2 | PARTIAL | fixture HMR/M5; WebContentsView/CDP/provider/sandbox do produto não testados |
| F0.3 | PARTIAL | prova Windows C: limitada; D:, matriz multiplataforma, writer e isolamento de processo não testados |
| F0.4 | PARTIAL | journal 15/15, node:sqlite e better-sqlite3 padrão passam; better-sqlite3/no-sandbox falha; ABI, matriz ADR-005 e writer não testados |
| F0.5 | PARTIAL | Docker fail-closed limitado; AppContainer, N4/N6/N8/N9, TOCTOU e runner do produto não testados |
| F0.6 | PARTIAL | control plane passa; streaming, cancelamento ativo, retomada, MCP e ações nativas não testados |
| F0.7 | PARTIAL | benchmark in-process sintético; IPC Electron, RSS multiprocesso, provider e preview não testados |
| F0.8 | PARTIAL | versões/presença verificadas; autenticação, ABI, termos, providers e produção não verificados |

## Estado remoto

Os PRs continuam abertos/draft, sem merge: PR15 `6143417`, PR16 `b8626fe`, PR17 `75398ae`. Os runs obrigatórios 49173015651, 49167922163 e 49175828665 estão verdes.

CI verde não substitui as provas técnicas ausentes. O closure deve manter G1 `BLOCKED/NOT_READY`; F1 não inicia.

EVIDENCE: `gh pr checks 15/16/17 --repo LMPrado-DZ23/argon` -> todos os jobs obrigatórios pass; auditoria independente -> nenhum item F0.2–F0.8 promove a PASS final.
