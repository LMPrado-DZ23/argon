# F0 — revisão independente consolidada das evidências

- Revisor: Aristotle
- Data: 2026-12-14
- Escopo: F0.2–F0.8 nos worktrees locais, sem edição pelo revisor
- Resultado: `G1_NOT_READY / BLOCKED`

## Matriz consolidada

| Item | HEAD verificado | Estado honesto | Limitação principal |
|---|---|---|---|
| F0.2 Electron | `b8626fe` | `PARTIAL` | WebContentsView/CDP/provider/sandbox reais não testados |
| F0.2 Preview | `7d7075b` | `PARTIAL` | primeira pintura, HMR real, crash do Electron e integração do produto não provados |
| F0.3 Path jail | `281b47c` | `PARTIAL / PASS_LIMITED_WINDOWS_FIXTURE` | D:, Linux, matriz multiplataforma e writer do produto não testados |
| F0.4 Checkpoint journal | `c376b76` | `PARTIAL` | matriz ADR-005, falhas adversariais, power-loss e integração não testados |
| F0.4 SQLite | `11a4da9` | `PARTIAL / PASS_LIMITED_STREAM_FENCE` | rebuild/ABI, matriz completa e writer real não testados |
| F0.5 Isolation | `c8ec42b` | `PARTIAL` | N9 reproduzido como falha; AppContainer, N4/N8 e runner não provados |
| F0.6 CLI protocol | `87d6a6f` | `PARTIAL / PASS_LIMITED_WITH_RESOLUTION` | streaming, cancelamento, resume, MCP, ações nativas e runner não testados |
| F0.7 Benchmark | `1f9483d` | `PARTIAL / PASS_LIMITED_SYNTHETIC` | somente harness in-process sintético; runtime real e RSS multiprocesso não provados |
| F0.8 Revalidation | `204b490` | `PARTIAL / G1_NOT_READY` | audit de produção: 5 vulnerabilidades (0 críticas, 2 altas, 3 moderadas) |

## Achados de consolidação

- `F0-CONS-001` HIGH: cópias antigas de `F0-08.json` e checkpoint existem em outros worktrees e não devem ser lidas como o snapshot atual de revalidação.
- `F0-CONS-002` MEDIUM: os worktrees não estão uniformemente nos SHAs revisados; os resultados são estados locais separados.
- `F0-CONS-003` MEDIUM: F0.3–F0.5 têm proveniência composta entre harness/código e documentação; essa distinção deve ser preservada.
- `F0-CONS-004` LOW: F0.5 ainda não tem revisão final refletida no checkpoint.

## Bloqueadores de G1

As lacunas acima impedem G1: integração real do preview/sandbox, matriz multiplataforma, rebuild/ABI e journal completo, isolamento de produção, controles ativos do protocolo CLI, benchmark real e remediação/qualificação de dependências e autenticação.

## Recomendação

G1 permanece `NOT_READY / BLOCKED`. Nenhum item deve ser promovido a `PASS` pleno. Não iniciar F1, não fazer merge e não publicar esta consolidação sem CI verde e autorização aplicável.
