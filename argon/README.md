# argon/ — plano, goal e estado do ARGON

Esta pasta é a **fonte de verdade** do projeto: o que construir, em que ordem, com que critério,
e onde o trabalho está. Não contém código de produto. Comece por [`../AGENTS.md`](../AGENTS.md).

## Direção do proprietário (vale acima de qualquer documento desta pasta)

1. O repositório oficial é `github.com/LMPrado-DZ23/argon`. Não criar outro.
2. O código do Open Lovable é a base: selecionar, aproveitar, adaptar, substituir ou reescrever.
   Não abandonar o código existente; não simplesmente copiar o projeto original.
3. Não preservar componente inseguro para manter compatibilidade.
4. Aplicar a arquitetura de segurança do ARGON, em especial o broker de ferramentas.
5. Nenhuma execução arbitrária por rota HTTP nem por comando produzido pelo modelo.
6. Corrigir isolamento de arquivos, execução de comandos, sandbox e preview.
7. Preservar a arquitetura de produto definida nos documentos mestres.
8. Preservar histórico, alterações locais e trabalho de outros agentes.
9. Não publicar documento interno, credencial ou evidência confidencial neste repositório.
10. O objetivo é superar o Open Lovable e o produto de referência, com superioridade comprovada
    por teste — não declarada. Não declarar conclusão sem testes e evidências reais.
11. A interface principal é um ambiente de criação de projetos (chat ~30%, preview ~70%), não um
    dashboard de métricas nem uma página que imita a interface.

Decisões datadas, com origem: [`docs/goal/DECISIONS.md`](docs/goal/DECISIONS.md).

## Estado vivo — `docs/goal/`

| Arquivo | Para quê |
|---|---|
| `NEXT_ACTION.md` | exatamente o próximo passo |
| `GOAL_STATE.json` | fase, autorização, limites de gasto, repositório, contadores |
| `REQUIREMENTS_STATUS.json` | status dos 96 requisitos (64 paridade + 32 superioridade) |
| `DECISIONS.md` · `BLOCKERS.md` | decisões e bloqueios |
| `SCOPE_BASELINE.json` | baseline de escopo por fase (variação > 20% exige revisão) |
| `REVALIDACAO.md` + `revalidacao/` | versões, licenças, APIs e autenticações conferidas em 2026-12-10 |
| `evidence/` · `checkpoints/` | saída real de comando por item; um checkpoint por item |

## Documentos mestres — `auditoria/`

| Documento | Conteúdo |
|---|---|
| `ARGON_PLANO_MASTER_V3.2_FINAL.txt` | escopo, fases F0–F12, esforço, MV-1, fail-closed, metas absolutas |
| `ARGON_GOAL_MASTER_V3.2_FINAL.txt` | loop de execução, fases e saídas, retomada, definição de pronto |
| `ARGON_START_GOAL.txt` | pré-condições (PARTE 0), revalidação, limites, ordem da F0 |
| `ARGON_RELEASE_GATES.md` | G1–G6 com checklist binário |
| `ARGON_ORCHESTRATION_POLICY.md` | papéis, revisão independente, registro por tarefa |
| `ARGON_PROJECT_ARCHITECTURE.md` · `ARGON_PROJECT_TREE.txt` | arquitetura e árvore de destino |
| `ARGON_MODULE_RESPONSIBILITY_MATRIX.csv` · `ARGON_MODULE_DEPENDENCY_GRAPH.md` | 50 módulos, interfaces e dependências |
| `ARGON_REQUIREMENTS_TRACEABILITY_MATRIX.csv` | 96 requisitos → módulo, teste, evidência, fase |
| `ARGON_THREAT_MODEL_V3.md` | camadas L1–L8, ameaças T1–T24, fail-closed |
| `ARGON_PREVIEW_ENGINE_V3.md` · `ARGON_FRAMEWORK_ACCEPTANCE.csv` | preview multi-serviço, 20 frameworks |
| `ARGON_PROVIDER_AUTH_MATRIX_V3.md` · `ARGON_PROVIDER_CAPABILITY_MATRIX.csv` · `ARGON_PROVIDER_HOMOLOGATION.csv` | 30 alvos de inferência, autenticação, 12 testes por alvo |
| `ARGON_SUPABASE_CAPABILITY_TRACE.csv` | 26 capacidades Supabase (+3 auxiliares) |
| `ARGON_OSS_REUSE_MATRIX.csv` | o que pode ser reaproveitado, módulo por módulo, com licença |
| `ARGON_UI_UX_SPECIFICATION.md` | layout, estados, atalhos, acessibilidade |
| `ARGON_BENCHMARK_PROTOCOL.md` · `ARGON_COMPETITIVE_SUPERIORITY_MATRIX_V3.csv` | medição e comparação |
| `ARGON_EXTERNAL_DEPENDENCIES.md` | dependências externas, bloqueios e alternativas |

## Decisões de arquitetura — `docs/adr/`

ADR-001 processos e RPC · ADR-002 isolamento e perfis · ADR-003 contrato de runtime ·
ADR-004 preview multi-serviço · ADR-005 estado e journal. **Status: PROPOSTOS.** As revisões
independentes (`REVISAO-*.md`) apontam bloqueadores ainda abertos; só valem como decisão depois de
conciliados e marcados ACEITOS.

## Auditoria da base e plano de integração — `docs/handoff/`

`HANDOFF.md` (índice e consolidação) · `04` auditoria da `main` · `05` auditoria da base real
(`e50c9b3`): o que já existe, o que sai e em que ordem · `06` baseline executada da suíte ·
`09-10` módulos, contratos e requisitos, com 27 incoerências do planejamento ainda por corrigir.

## Avisos de leitura

- Os documentos mestres foram escritos **antes** da decisão de usar este fork como base: onde dizem
  "monorepo novo" ou "nenhuma linha de código", vale a direção acima e o `HANDOFF.md` §C.
- Cabeçalhos "NÃO INICIAR SEM AUTORIZAÇÃO" descrevem o congelamento antigo. A autorização vigente é
  a de `docs/goal/GOAL_STATE.json`.
- Números canônicos: 64 paridade · 32 superioridade · 30 alvos de inferência · 20 frameworks ·
  26 capacidades Supabase · 50 módulos · fases F0–F12 · 6 gates · 271–363 dev-dias (estimativa).
- A investigação do produto de referência não está neste repositório e não é necessária para construir.
