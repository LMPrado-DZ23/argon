# ARGON — HANDOFF TÉCNICO (primeira entrega do Goal Mestre de Transferência)

Data: 2026-12-10 · Orquestrador: Claude (Claude Code) · Estado: `IN_PROGRESS` — F0 autorizada (D-17)
Qualquer harness continua a partir daqui lendo este arquivo e `docs/goal/NEXT_ACTION.md`.

**Onde isto vive (D-24):** a pasta `argon/` do repositório `github.com/LMPrado-DZ23/argon` (branch
`argon/dev`) é a **fonte de verdade** do plano, do goal, dos ADRs e do estado. O que NÃO é publicado e
fica só na máquina do proprietário: a engenharia reversa do Nexus (`ARGON_NEXUS_*`, capturas, mapas de
IPC/MCP, `argon-recon/`) e os itens 1–3 deste índice. Nenhum agente precisa deles para construir: os
requisitos de paridade estão descritos como comportamento na matriz de rastreabilidade.

## Índice dos 16 itens

| # | Item | Onde está |
|---|---|---|
| 1 | Inventário das duas pastas | interno, não publicado |
| 2 | Documentos oficiais e hashes | interno, não publicado (lista dos oficiais: `README.md` da pasta `argon/`) |
| 3 | Descobertas sobre o produto de referência | interno, não publicado |
| 4 | Auditoria do Open Lovable — `main` (69bd93b) | `04-auditoria-open-lovable.md` + `revisao-deepseek-04.md` + Codex (§A abaixo) |
| 4b | Auditoria delta — ponta da pilha (e50c9b3), **a base real** | `05-auditoria-delta-ponta-da-pilha.md` |
| 4c | Baseline executada da suíte na ponta | `06-baseline-ponta.md`; `docs/goal/evidence/BASELINE-PONTA-e50c9b3.json` |
| 5 | Mapa de componentes reaproveitáveis | `05-…` §5 (822 arquivos classificados); `04-…` §6 (38 linhas, só `main`) |
| 6 | Diferenças Open Lovable × ARGON | `04-…` §7; `05-…` §4 |
| 7 | Problemas de segurança e arquitetura | `05-…` §2 (os 28 reconferidos) e §3 (novos); §B abaixo |
| 8 | Monorepo e estrutura final | `docs/adr/ADR-001` (estrutura de pastas); §C abaixo |
| 9 | Módulos e contratos | `09-10-modulos-contratos-requisitos.md` §1–§2; ADR-001..005 |
| 10 | Requisitos e critérios de aceite | `09-10-…` §4; `auditoria/ARGON_REQUIREMENTS_TRACEABILITY_MATRIX.csv` |
| 11 | Plano de integração e migração incremental | `05-…` §7; §C abaixo |
| 12 | Git, branches e rollback | §D abaixo |
| 13 | Dependências e bloqueios externos | `docs/goal/REVALIDACAO.md`; `docs/goal/BLOCKERS.md` |
| 14 | Primeira fatia vertical comprovável | `05-…` §8 |
| 15 | Próxima ação exata | `docs/goal/NEXT_ACTION.md`; §E abaixo |
| 16 | Autorização e orçamento | `docs/goal/GOAL_STATE.json`; D-17, D-18; §F abaixo |

## A. Pareceres independentes consolidados

| Objeto | Autor | Revisor | Veredito | Efeito |
|---|---|---|---|---|
| Auditoria 04 (`main`) | Claude Opus | DeepSeek (`deepseek-reasoner`, via agente) | aprovado com ressalva | fatos conferem; severidade deve separar "app atual" (dano na VM de nuvem) de "reuso local" (dano na máquina do usuário) |
| Auditoria 04 (`main`) | Claude Opus | Codex CLI | reprovado como está | B2, B3, C2, C3 confirmados; B1 (CSRF) e C1 (mistura entre usuários) NOT_TESTED; 3 achados novos |
| Recomendação estrutural (C) "repo novo" | Claude Opus | Codex: prefere (B) · DeepSeek: espelho privado | — | **rejeitada pelo proprietário** (D-20): base = fork existente |
| ADR-001..005 | Opus/Sonnet | Codex CLI | 4 reprovados, ADR-004 com ressalva | ver `docs/adr/REVISAO-CODEX-ADRS.md`; conciliação pendente |
| ADR-001..005 | Opus/Sonnet | DeepSeek | (em execução) | `docs/adr/REVISAO-DEEPSEEK-ADRS.md` |

Limite comum: todas as revisões foram de leitura. Nenhum payload de ataque foi executado.

## B. Segurança na base real (e50c9b3) — o que governa o primeiro commit

Dos 28 problemas da `main`: CORRIGIDO 5 · MITIGADO 10 · MUDOU DE FORMA 4 · PERSISTE 9.

- **Persiste (bloqueador):** B2 — `<command>` vindo do corpo da requisição é executado (`app/api/apply-ai-code-stream/route.ts:272,702`).
- **Mudou de forma:** B1 — há autenticação e bloqueio cross-site, mas `run-command` roda `sh -c`; C1 — fluxo novo isola por projeto, legado ainda usa `global.` em 24 arquivos.
- **Mitigado, não resolvido:** B3 (validação de caminho só léxica), C2, C3 (sem `--ignore-scripts`).
- **Novos (4 HIGH):** N1 shell completo em todo caminho de comando; N2 portão aberto a processo local em dev sem senha; N3 SQL do modelo aplicado no Supabase com token de gestão (aprova-se o caminho, não o SQL); N4 conector secreto exposto por Edge Function com anon key.
- `npm audit` (executado): 27 vulnerabilidades, 2 críticas (`next`, `cross-spawn`).

## C. Estratégia de integração (D-20, D-23)

Open Lovable é a base de código; ARGON é a arquitetura de destino. Sem repositório novo, sem
recomeçar do zero. Caminho incremental (detalhe em `05-…` §7):

| Etapa | O que acontece | Rotas/arquivos | Fecha |
|---|---|---|---|
| 0 — 1º commit de produto | removem-se as 7 rotas de execução/instalação/escrita, `app/generation`, `app/builder` | `run-command*`, `apply-ai-code*`, `install-packages*`, `detect-and-install-packages` | B2, N1, N2 |
| 1 | `backendApply` e `connectorSecretsPush` atrás de flag desligada; auto-aplicação decidida no servidor | conectores, Supabase | N3, N4 |
| 2 | sai o sandbox de nuvem, a geração legada e o scrape | 20 rotas; `lib/sandbox/providers`, E2B, Vercel, Firecrawl | legado sem caminho |
| 3 | `projects`, `v1/**`, configurações viram RPC tipado no processo main | 17 rotas | fim do HTTP como transporte |
| 4 | sai o servidor Next; renderer passa a Vite | `middleware.ts`, `start-studio`, `next` | arquitetura dos ADRs |

Estrutura de destino: `apps/desktop/src/{main,preload,renderer,core,agent-host,runner}` +
`packages/*` (ADR-001), criada **dentro** do fork. Barreira contra o legado: ESLint
`no-restricted-imports`, dependency-cruiser no CI, gate de grep para `child_process`/`listen(`.

Em quarentena até ser refeito atrás do broker (fora do MV-1): 50 conectores, SQL no Supabase,
publicação, push ao GitHub, identidade/workspaces (fora do desktop).

Pendência de coerência: os ADRs foram escritos para um monorepo novo. A rodada de conciliação
precisa (1) resolver os bloqueadores do Codex e (2) casar cada decisão com o que a ponta já
tem — por exemplo ADR-005 (`better-sqlite3`) × `lib/persistence/sqlite.ts` (usa `node:sqlite`),
e o worker durável existente × `core`/`agent-host` do ADR-001.

## D. Git, branches e rollback

- Repositório: `LMPrado-DZ23/argon` (`upstream` = firecrawl/open-lovable). Branch de integração e
  padrão: `argon/dev`, criada em `e50c9b38` (ponta de `feat/connectors`). Trabalho de fase em
  `argon/f0-<item>`, um worktree por agente.
- Nunca direto na `main`; sem force-push; commits pequenos; PR para integrar; os 14 PRs do
  proprietário (#1–#14) não são fechados nem mesclados por este goal.
- Agentes escritores: um worktree por agente, a partir de `argon/dev`; integração por PR/merge na
  `argon/dev`, um de cada vez. Rollback = `git revert` do merge; checkpoint por item em
  `docs/goal/checkpoints/`.
- Nunca publicar: `ARGON_NEXUS_*`, capturas do produto de referência, `argon-recon/`, credenciais.

## E. Paralelismo medido e próxima ação

Baseline na ponta (Windows 11, 32 CPUs lógicas, Node 26.13.0), executada em 2026-12-10:

| Ciclo | Tempo | Resultado |
|---|---|---|
| rápido (lint + typecheck + api/code/integration/roadmap) | ~1,25 min | verde |
| completo (`npm run check`) | ~5,0 min | verde (414 testes) |
| E2E Playwright | ~2,4 min | 34 passam, **1 falha preexistente** (`tests/e2e/visual-workflow.spec.ts:9`, só na suíte completa) |
| Postgres (Docker 17-alpine) | ~6 s | 11/11 |

Consequência: 4 a 6 agentes escrevendo, cada um no seu worktree, rodando o ciclo rápido; o E2E usa
as portas 3100–3103 e roda **serializado**, só na integração. `test:auth-server` e os provedores
reais ficaram NOT_TESTED (sem imagem/credencial).

Próxima ação: conciliar os ADRs (bloqueadores do Codex + DeepSeek + base real) → marcar ACEITOS →
spikes F0.2–F0.7 em paralelo, em branches `argon/f0-<item>`.

## F. Autorização e orçamento

- Autorização: concedida para a F0 em 2026-12-10 ("Sim, autorizo a F0"), D-17.
- Gasto novo: `MAX_NEW_SPEND_BRL = 0` continua gravado. O proprietário já disse que zero não serve
  para a execução; o novo teto **ainda não foi informado**. A F0 não depende dele.
- Decisões do proprietário em aberto: teto de gasto; BALANCED sem rede de saída (ADR-002 × threat
  model §1.1); limites de checkpoint do ADR-005 (64 MiB/arquivo, 2 GiB, 30 dias).

## G. O que este handoff NÃO prova

- Nenhum código de produto foi escrito; nenhuma capacidade do ARGON está implementada (0/64, 0/32).
- Auditorias e revisões são estáticas. A única execução real é a baseline da suíte existente.
- Os ADRs estão PROPOSTOS, não aceitos. G1 exige os 6 spikes com evidência.
- A interface de referência (`ARGON_NEXUS_MAPA_VISUAL.md`) diverge da captura real do Nexus e
  precisa de correção antes de guiar a UI.
- 27 incoerências do planejamento (`09-10-…` §6) seguem sem correção nos documentos-fonte.
