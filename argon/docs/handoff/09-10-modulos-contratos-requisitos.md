# ARGON · 09-10 · Módulos, contratos e requisitos (mapa condensado e conferido)

**Data:** 2026-12-10 · **Papel:** analista de requisitos · **Natureza:** leitura das fontes, nenhuma alteração nelas, nenhum commit.
**Fontes (todas em `argon/auditoria/` salvo indicação):** `ARGON_MODULE_RESPONSIBILITY_MATRIX.csv`, `ARGON_MODULE_DEPENDENCY_GRAPH.md`, `ARGON_PROJECT_ARCHITECTURE.md`, `ARGON_PROJECT_TREE.txt`, `ARGON_REQUIREMENTS_TRACEABILITY_MATRIX.csv`, `ARGON_RELEASE_GATES.md`, `ARGON_PLANO_MASTER_V3.2_FINAL.txt`, `ARGON_FRAMEWORK_ACCEPTANCE.csv`, `ARGON_SUPABASE_CAPABILITY_TRACE.csv`, `ARGON_PROVIDER_HOMOLOGATION.csv`, `ARGON_UI_UX_SPECIFICATION.md`, `argon/docs/goal/REQUIREMENTS_STATUS.json`. Para os contratos consultei também `ARGON_GOAL_MASTER_V3.2_FINAL.txt`, `ARGON_THREAT_MODEL_V3.md`, `ARGON_PREVIEW_ENGINE_V3.md`, `ARGON_ORCHESTRATION_POLICY.md`, `ARGON_NEXUS_MATRIZ_PARIDADE.csv`, os cabeçalhos de `ARGON_NEXUS_MAPA_IPC.json` e `ARGON_NEXUS_MAPA_MCP.json`, `docs/goal/{DECISIONS.md,SCOPE_BASELINE.json,GOAL_STATE.json}` e `painel/{inicializar-estado,gerar-arquitetura,gerar-painel}.py`.

**Método.** Toda contagem, ordenação, grafo e tabela de módulos/requisitos deste arquivo saiu do script do Apêndice A, rodado nesta sessão com `python -I -X utf8`. A §3 cola a saída sem edição. Os textos de análise (§2, §5, §6) são leitura minha e dizem quando são inferência. Convenções: `F2/F7` conta como F2 nas somas; `*` em "depende de" marca dependência de **contrato** (não de implementação); `G` em "proibido depender de" é a regra global descrita logo abaixo da tabela.

---

## 1. Mapa de módulos

### 1.1 Os 50 módulos

| ID | módulo | camada | fase | diretório | interface pública | depende de | proibido depender de | nº req. |
|---|---|---|---|---|---|---|---|---|
| M01 | electron-main | app | F1 | `apps/desktop/src/main` | `createWindows(), lifecycle` | M06, M07, M08 | G | 0 |
| M02 | preload-bridge | app | F1 | `apps/desktop/src/preload` | `window.argon.*` | M06 | G | 0 |
| M03 | renderer-shell | app | F1 | `apps/desktop/src/renderer` | `App(), routes` | M02, M04 | G | 0 |
| M04 | design-system | app | F1 | `packages/ui` | `Button, Panel, Table` | — | G | 1 |
| M05 | admin-web | app | F12 | `apps/admin` | `REST admin` | M07 | G | 2 |
| M06 | rpc-contract | core | F1 | `packages/shared` | `registry, schemas` | — | G | 0 |
| M07 | state-store | core | F1 | `apps/desktop/src/main/state` | `open/tx/journal` | M06 | G | 4 |
| M08 | project-store | core | F1 | `apps/desktop/src/main/projects` | `list/create/open` | M06, M07, M23 | G | 8 |
| M09 | config-settings | core | F1 | `apps/desktop/src/main/settings` | `get/set, profile` | M06, M07 | G | 3 |
| M10 | agent-supervisor | agent | F2 | `apps/desktop/src/main/agent` | `start/cancel/resume` | M06, M11, M06*, M22 | G | 10 |
| M11 | runtime-anthropic | runtime | F2 | `packages/runtime-anthropic` | `createRuntime()` | M06, M17 | G | 0 |
| M12 | runtime-openai | runtime | F7 | `packages/runtime-openai` | `createRuntime()` | M06, M17 | G | 0 |
| M13 | runtime-cli | runtime | F7 | `packages/runtime-cli` | `createRuntime()` | M06, M24 | G | 0 |
| M14 | runtime-local | runtime | F7 | `packages/runtime-local` | `createRuntime()` | M06 | G | 2 |
| M15 | provider-catalog | runtime | F7 | `packages/catalog` | `providers(), route()` | M06 | G | 1 |
| M16 | auth-oauth | security | F6 | `apps/desktop/src/main/auth` | `begin/complete/refresh` | M06, M17 | G | 0 |
| M17 | credential-vault | security | F2 | `apps/desktop/src/main/vault` | `put/get/rotate/redact` | M06 | G | 0 |
| M18 | orchestration | agent | F11 | `apps/desktop/src/main/orchestration` | `dispatch/status` | M10, M35, M45 | G | 1 |
| M19 | mcp-host | agent | F9 | `apps/desktop/src/main/mcp` | `connect/tools/call` | M06, M22 | G + credencial do host | 1 |
| M20 | skills-engine | agent | F9 | `apps/desktop/src/main/skills` | `install/list/validate` | M06, M23 | G + credencial do host | 0 |
| M21 | memory-store | agent | F11 | `apps/desktop/src/main/memory` | `remember/recall` | M07 | G | 0 |
| M22 | tool-broker | core | F2 | `apps/desktop/src/main/broker` | `invoke(), audit()` | M06, M23, M24, M26, M25* | G | 7 |
| M23 | path-jail | security | F0 | `packages/sandbox/path` | `resolve/openSafe` | — | G | 0 |
| M24 | process-sandbox | security | F2 | `packages/sandbox/process` | `run/killTree` | M23 | G | 2 |
| M25 | egress-guard | security | F3 | `packages/netpolicy` | `allow/check` | — | G | 1 |
| M26 | approval-policy | security | F2 | `apps/desktop/src/main/approval` | `decide/grant` | M06, M07 | G | 0 |
| M27 | preview-supervisor | preview | F2 | `apps/desktop/src/main/preview` | `start/stop/bounds` | M24, M28, M29* | G | 9 |
| M28 | preview-probe | preview | F2 | `apps/desktop/src/main/preview/probe` | `waitReady/allocatePort` | M24 | G | 2 |
| M29 | diagnostics | preview | F3 | `apps/desktop/src/main/diagnostics` | `push/recent` | M06 | G | 1 |
| M30 | element-mapper | visual | F4 | `apps/desktop/src/main/visual` | `select/map/apply` | M22, M27, M31 | G | 1 |
| M31 | code-editor | visual | F4 | `apps/desktop/src/renderer/editor` | `Editor(), Diff()` | M02, M04 | G | 1 |
| M32 | terminal | visual | F3 | `apps/desktop/src/renderer/terminal` | `Terminal(), exec()` | M02, M24 | G | 0 |
| M33 | checkpoints | data | F2 | `apps/desktop/src/main/checkpoints` | `create/restore` | M07, M23 | G | 2 |
| M34 | history-timetravel | data | F5 | `apps/desktop/src/main/history` | `timeline/diff/snapshot` | M33, M31 | G | 2 |
| M35 | git-service | git | F6 | `apps/desktop/src/main/git` | `init/review/commit` | M24, M33 | G + lib GPL linkada | 10 |
| M36 | github-client | git | F6 | `apps/desktop/src/main/github` | `connect/repos/bind` | M16, M35 | G | 3 |
| M37 | backends-supabase | backend | F8 | `apps/desktop/src/main/backends/supabase` | `oauth/link/read/apply` | M16, M17, M26 | G | 10 |
| M38 | backends-adapters | backend | F8 | `apps/desktop/src/main/backends/adapters` | `connect/query/migrate` | M17, M26 | G | 1 |
| M39 | deploy-service | ops | F10 | `apps/desktop/src/main/deploy` | `plan/deploy/rollback` | M24, M35, M40 | G | 2 |
| M40 | test-runner | quality | F10 | `apps/desktop/src/main/testing` | `run/a11y/evidence` | M27, M29 | G | 2 |
| M41 | benchmark-harness | quality | F0 | `tools/benchmark` | `run/report` | — | G | 0 |
| M42 | telemetry | ops | F2 | `apps/desktop/src/main/telemetry` | `record/report` | M07 | G | 2 |
| M43 | updater | ops | F12 | `apps/desktop/src/main/updater` | `check/apply/rollback` | M01, M06, M17 | G | 2 |
| M44 | installer-branding | ops | F12 | `build/` | `build scripts` | M04 | G | 1 |
| M45 | goal-engine | core | F5 | `apps/desktop/src/main/goal` | `create/step/resume` | M07, M33 | G | 1 |
| M46 | docs-assets | docs | F1 | `docs/, assets/` | `—` | — | G | 0 |
| M47 | panel | docs | P | `argon/painel` | `gerar-painel.py` | — | G | 0 |
| M48 | security-suite | quality | F3 | `test/security` | `run()` | M23, M24, M25 | G | 0 |
| M49 | voice | agent | F9 | `apps/desktop/src/main/voice` | `start/stop/transcribe` | M24 | G | 1 |
| M50 | attachments | agent | F9 | `apps/desktop/src/main/attachments` | `add/list/read` | M22, M23 | G | 0 |

**`G`** = `runtime→broker; renderer→main direto; admin→renderer; preview→IPC`. A coluna "Dependências proibidas" do CSV tem **um único valor distinto nas 50 linhas** (a string acima é fixa em `painel/gerar-arquitetura.py:211`); não é regra por módulo. As regras por módulo estão em `ARQUITETURA §7` e foram anexadas aqui só onde existem: M35 (Git é processo, não biblioteca GPL linkada), M19 e M20 (sem herança de credencial do host). Vale ainda "qualquer módulo ↛ M17 por caminho indireto". Edite o gerador, não o CSV: `ARGON_MODULE_RESPONSIBILITY_MATRIX.csv`, o grafo `.md`, a árvore e `ARGON_PROJECT_ARCHITECTURE.md` são gerados por `painel/gerar-arquitetura.py` (`ARQUITETURA §9`).

### 1.2 Módulos por fase (contagem)

| fase | nº de módulos | módulos |
|---|---|---|
| F0 | 2 | M23, M41 |
| F1 | 9 | M01, M02, M03, M04, M06, M07, M08, M09, M46 |
| F2 | 10 | M10, M11, M17, M22, M24, M26, M27, M28, M33, M42 |
| F3 | 4 | M25, M29, M32, M48 |
| F4 | 2 | M30, M31 |
| F5 | 2 | M34, M45 |
| F6 | 3 | M16, M35, M36 |
| F7 | 4 | M12, M13, M14, M15 |
| F8 | 2 | M37, M38 |
| F9 | 4 | M19, M20, M49, M50 |
| F10 | 2 | M39, M40 |
| F11 | 2 | M18, M21 |
| F12 | 3 | M05, M43, M44 |
| P | 1 | M47 |
| total | 50 | (M47 `panel` é fase "P": ferramenta interna, fora das 13 fases) |

### 1.3 Módulos do MV-1

Derivação: o MV-1 é "entregue ao fim de F2" (Plano §5), então partem os 19 módulos de F1 e F2; cada um foi mantido ou cortado pela capacidade que atende. O fechamento por dependência `impl` desses 19 puxa **um** módulo de outra fase (M23, F0) e **nenhum** de fase maior que F2 (script (b)).

**MV-1 = 18 módulos:** M01, M02, M03, M04, M06, M07, M08, M09, M10, M11, M17, M22, M23, M24, M26, M27, M28, M33.

| módulo | de fase | por quê entra / sai |
|---|---|---|
| M01 M02 M03 M04 M06 M07 M08 M09 | F1 | cap. 1, 2, 5: shell, ponte, renderer, tema, RPC, estado, projetos, chave/configuração (F-SET-01/02) |
| M10 M11 M17 | F2 | cap. 2, 4, 5: supervisor/fila/stream, runtime Anthropic (API), cofre |
| M22 M26 M33 | F2 | cap. 6, 9, 10: broker, aprovação por política, checkpoint/restore |
| M24 M27 M28 | F2 | cap. 3, 7, 8: execução supervisionada, WebContentsView, prontidão tripla |
| **M23** | **F0** | entra de outra fase: é dependência `impl` de M08, M22 e M33 (jail por handle em toda escrita) |
| M42 telemetria | F2 | **fica fora do MV-1**, mas dentro do G2 ("custo por tarefa medido e exibido") |
| M46 docs-assets | F1 | fora: não executa nada; entra só na entrega documental |
| M25, M29 | F3 | **só o contrato** entra em F2 (M22→M25* e M27→M29*); a implementação é F3 |
| M13 runtime-cli | F7 | fora do MV-1 (cap. 4 aceita "runtime delegado OU API"), **mas o G2 exige 1 CLI por protocolo**: ver achado A2 |
| M40 test-runner / M48 security-suite | F10 / F3 | fora; a cap. 11 (Playwright) e os T1..T4/T11/T13 do G2 não têm módulo em F≤2: ver achados M1 e M7 |

| # | capacidade do MV-1 (Plano §5) | módulos | observação |
|---|---|---|---|
| 1 | App Electron instalável em dev | M01 M02 M03 M04 M06 M07 | "em dev": o instalador é M44 (F12) |
| 2 | Chat à esquerda (~30%) | M03 M04 M10 | |
| 3 | Preview real à direita (~70%), WebContentsView | M27 M28 M24 (+contrato M29) | requisitos F-PRV-* estão em F3 (achado A3) |
| 4 | Um agente oficial autenticado | M10 M11 M17 M22 | só o caminho API é viável em F2: M13 é F7, M16 (OAuth/device flow) é F6 |
| 5 | Uma API externa configurada e testável ("testar conexão") | M09 M11 M17 | M11 só declara `createRuntime()`; "testar conexão" não tem interface em nenhum módulo |
| 6 | Criar/alterar arquivos reais via broker | M22 M23 M26 M33 | |
| 7 | Execução do projeto (dev server supervisionado) | M24 M27 M28 | F-PRJ-07 (confiança) é pré-requisito lógico |
| 8 | Atualização automática do preview após salvar | M22 M27 M28 | exige contrato de eventos (C5) |
| 9 | Checkpoint antes de cada mutação | M33 M07 M22 | |
| 10 | Restauração de uma tarefa | M33 M10 M07 | F-CHT-07 |
| 11 | Teste real com Playwright provando o fluxo | nenhum | `playwright.config.ts` está na árvore (PROJECT_TREE) mas nenhum módulo F≤2 o hospeda |

---

## 2. Contratos exigidos antes do código

Os cinco ADRs da F0.1 (Goal Master §3, linhas 160-161; `NEXT_ACTION.md`) são: **ADR-001** processos/RPC, **ADR-002** isolamento e perfis, **ADR-003** contrato de runtime, **ADR-004** preview multi-serviço, **ADR-005** estado e journal. Regra: F0.1 fecha antes de qualquer spike (Plano §2.6). Nenhum arquivo de contrato existe ainda: `docs/adr/` não foi criado, e as "interfaces públicas" dos módulos são só nomes de função (`invoke(), audit()`, `decide/grant`), sem assinatura nem tipo. Abaixo, "definido" é o que os documentos já fixam; "em aberto" é o que o ADR precisa decidir.

### C1 · RPC tipado com capability (ADR-001)
- **Onde:** Goal Master §3 F1 (linha 174); matriz de módulos M06 e M02 (linhas 7 e 3); `RELEASE_GATES` G2 (linha 36); `THREAT_MODEL_V3` T13 (linha 58) e `ipc/ capability matrix` (linha 93); `ARQUITETURA` §3 (fluxo) e §7 (renderer ↛ main direto); referência de paridade: `ARGON_NEXUS_MAPA_IPC.json` com 173 canais (79 invoke, 94 evento/auxiliar).
- **Definido:** schemas zod na fronteira; `window.argon.*` **gerado** do contrato; 100% dos métodos com schema e capability declarada; capability **por janela**; renderer sem `fs`/`net`; preview sem preload nem IPC; admin (M05) é app separado com REST próprio.
- **Em aberto:** modelo de processos (supervisor e broker no main ou em `utilityProcess`; o Plano §6 lista `rpc, sandbox` sob `apps/desktop/main`, a matriz põe M06 em `packages/shared`); transporte (invoke/handle, MessagePort); o que **é** uma capability (por método, por janela, por projeto, concedida por quem, revogável?); envelope de erro (a UI §7 exige "código estável + texto traduzido + detalhe técnico"); cancelamento (AbortSignal ponta a ponta); versionamento do contrato; geração do preload; como 173 canais de paridade viram métodos (agrupamento por domínio).

### C2 · ToolDef / ToolResult do broker (ADR-001 para a forma, ADR-002 para risco e perfil)
- **Onde:** M22 (linha 23: "~70 ferramentas; autorização no dispatcher", `invoke(), audit()`, "0 escape; auditoria"); `ARQUITETURA` §1.5 e §3 ("o modelo não tem mãos", ferramentas por injeção); `THREAT_MODEL_V3` §5 (perfil mínimo por operação) e §6; `RELEASE_GATES` G2 (linhas 37-38, modos "aplicados no dispatcher"); F-AGT-03, F-CHT-04/05; M26 `decide/grant`; `ORCHESTRATION_POLICY` linha 14 (Arquiteto é dono dos "contratos RPC/tool/runtime"). Referência (Nexus, não é contrato do ARGON): `ARGON_NEXUS_MAPA_MCP.json` com 42 ferramentas, `allowedTools` derivado das definições e `canUseTool` negando o resto.
- **Definido:** a taxonomia de risco já existe em `SUPABASE_CAPABILITY_TRACE` (classe leitura / escrita local / escrita externa / irreversível; rollback; dry-run; aprovação SIM/POLÍTICA) e serve de molde de campos; erro `APPROVAL_REQUIRED` (F-CHT-05); autorização no dispatcher; auditoria; checkpoint "antes de cada mutação" (M33); `project_script`/`project_action` exigem perfil BALANCED com egress.
- **Em aberto:** **não há ADR para este contrato** (os cinco não o nomeiam; sugestão: anexo de ADR-001 + campos de perfil em ADR-002). Faltam: o schema de `ToolDef` (nome, schema de entrada, classe de risco, capability exigida, perfil mínimo, modos em que é permitido, política de checkpoint, timeout, idempotência) e de `ToolResult` (ok/erro tipado, diff, artefatos, redação, id de auditoria, resultado parcial em streaming); a **matriz modo × ferramenta** (chat/plan/build/review); o catálogo das ferramentas (M22 diz ~70, F-AGT-03 diz ~60 em 8 domínios; nenhuma lista); como ferramentas de MCP/skills se registram (M19, F9); como o CLI delegado enxerga as ferramentas do broker (THREAT_MODEL §6: "o broker não o limita").

### C3 · Contrato de runtime de agente (ADR-003)
- **Onde:** Goal Master F0.1/F0.6; M10 (`start/cancel/resume`, depende de M06 por contrato), M11–M14 (`createRuntime()`), M15 (`providers(), route()`); `THREAT_MODEL_V3` §6 (fronteira por runtime); Plano §8 e `PROVIDER_HOMOLOGATION` (12 comportamentos por alvo); `UI_UX` §2 (descritor "tool calling: nativo/parcial/nenhum"); S19, S22; decisão D-03.
- **Definido:** 4 famílias (CLI delegado, SDK, API HTTP, local/compatível); o runtime **recebe** ferramentas e nunca as cria (runtime ↛ broker); CLI por protocolo, **não PTY**; credencial só pelo cofre, nunca a de outro app; 12 comportamentos observáveis (conexão, autenticação, inferência real, streaming, cancelamento, tool calling, MCP, retomada, falha de autenticação, limite/cota, tratamento de erro, redação).
- **Em aberto:** esquema dos eventos do runtime (delta de texto, chamada e resultado de ferramenta, uso/custo, erro, fim); semântica de cancelar e retomar; **quem guarda o estado da conversa** (supervisor ou o CLI/SDK); descritor de capacidades (tool calling, contexto, custo); taxonomia de erro (auth, cota, rede, modelo) que alimenta o fallback (S22); como injetar ferramentas do broker num CLI delegado; modo headless exigido de cada CLI (revalidação 1.1); contrato de reconciliação quando o fallback troca de provedor no meio da escrita.

### C4 · Sandbox e perfis de isolamento (ADR-002)
- **Onde:** `THREAT_MODEL_V3` §1 (8 camadas L1..L8), §1.1 (PARANOID/BALANCED/PERMISSIVE), §5 (fail-closed e tabela operação × perfil mínimo), §6; Plano §7; M23 `resolve/openSafe`, M24 `run/killTree`, M25 `allow/check`, M26 `decide/grant`; Plano §2.5 ("F3 ← F2 e ADR de isolamento"); spikes F0.3 e F0.5.
- **Definido:** o que cada camada garante e não garante; os três perfis em tabela; regra "permissão nunca sobe sozinha" (bloquear, permitir só o comprovadamente seguro, oferecer configuração assistida, exibir risco, exigir autorização por projeto para perfil menos restritivo); 24 ameaças com teste desenhado; diretórios do harness de segurança.
- **Em aberto:** o mecanismo de cada perfil no Windows (Job Object não é sandbox; AppContainer × WSL2 × Docker só se decide com o spike F0.5); API de `run()` (env saneado, cwd, tetos, handle de política de rede, stdout em fluxo); definição fina de PERMISSIVE ("L2 aviso") e onde o perfil por projeto é guardado e quem o rebaixa; o pacote `sandbox-contract` do Plano §6 não existe na matriz de módulos (M23/M24 estão em `packages/sandbox/{path,process}`); o fluxo "BLOCKED + assistente"; escopo de macOS/Linux (G4 diz "macOS verde no escopo suportado" sem definir o escopo).

### C5 · Eventos para o renderer (ADR-001; diagnóstico em ADR-004)
- **Onde:** M06 ("contrato RPC, schemas, erros, eventos"); `ARQUITETURA` §3 ("eventos → renderer → preview atualiza"); F-SYS-02 (event bus tipado, "renderer nunca perde evento (replay)", fase F5); M10 (streaming); M29 `push/recent` e a tipagem `compile | runtime | http | network | missing-package | timeout` (+ `service-down`) em `PREVIEW_ENGINE` §3 e §5; `UI_UX` §3 (18 estados de interface); F-AGT-02 (primeiro token < 2 s p95).
- **Definido:** categorias que a UI precisa receber (texto parcial e chamadas de ferramenta em tempo real, aprovação pendente, fila pausada, erro de compilação com arquivo:linha, serviço caído, atualização pronta); tipos de diagnóstico; `aria-live` para streaming.
- **Em aberto:** a taxonomia e o payload de cada evento; entrega (ordem, backpressure, reconexão, **replay**: F-SYS-02 está em F5 mas o contrato é necessário em F1/F2); assinatura por janela com capability; relação com o journal (evento derivado do journal ou emitido à parte); versionamento.

### C6 · Modelo de dados e journal (ADR-005)
- **Onde:** M07 (`open/tx/journal`, "SQLite + journal; reconciliação", teste "kill -9 sem corrupção"), M33 (blob store, journal, restore byte-a-byte), M45 e Plano §3.2 / Goal Master §7 (tabelas do PRODUCT_GOAL: `goal`, `goal_item`, `checkpoint`, `decision`, `blocked`, com colunas listadas), Goal Master §2 ("falha no meio de escrita → checkpoint + journal + reconciliação antes de retry"), spike F0.4, G2 (linhas 37 e 42), S10, S32 (rebuild), F-SYS-01..04, `THREAT_MODEL_V3` L5 ("SQLite por projeto").
- **Definido:** motor SQLite (`better-sqlite3`); as 5 tabelas do PRODUCT_GOAL; invariantes por teste (kill -9 sem corrupção, restore byte-a-byte, cancelar sem corromper); checkpoint antes de cada mutação.
- **Em aberto:** topologia (um banco global × um por projeto: L5/T12 sugere por projeto, M07 descreve um só); formato do journal (intenção → aplicação → commit; política de fsync); granularidade do checkpoint e relação com git (M35, F-GIT-07) e com o blob store; algoritmo de reconciliação na partida (inclui processos órfãos, PREVIEW_ENGINE §5); migrações do esquema do app; concorrência (S10 pede "robusto e concorrente"); retenção (lixeira de 30 dias de F-PRJ-04).

### C7 · Preview multi-serviço (ADR-004)
- **Onde:** `PREVIEW_ENGINE_V3` §3 (PreviewSupervisor → ProjectRuntime → ServiceRuntime/ViewRuntime), §4 (adapters), §5 (estados), §6 (AC-01..AC-14); M27 `start/stop/bounds`, M28 `waitReady/allocatePort`; `FRAMEWORK_ACCEPTANCE`.
- **Definido:** arquitetura em árvore; prontidão tripla (stdout, HTTP, TCP; backoff 100 ms a 2 s, máx 90 s); porta determinística por hash com fallback efêmero; partição `persist:argon-preview-<projectId>`; 14 critérios de aceite; o adapter declara "comando de dev, porta, padrão de rota, sinais de prontidão, método de build".
- **Em aberto:** o manifesto de serviços do projeto (existe só a menção a `preview.url`/`preview.health`, §7); como o Compose vira serviços; formato do roteiro de login (AC-11); como o overlay do seletor de elemento conversa com o ARGON **sem preload e sem IPC** (L6) e ainda devolve identificador estável (AC-13); o "N minutos" de suspensão; o que é obrigatório em F3 (ver achado A5).

### 2.8 Resumo por ADR

| ADR | decide | perguntas que precisam de resposta antes do código |
|---|---|---|
| 001 processos/RPC | C1, C5, forma de C2 | processo do supervisor/broker; transporte; modelo de capability; envelope de erro; taxonomia de eventos e replay; schema de `ToolDef`/`ToolResult` e matriz modo × ferramenta |
| 002 isolamento e perfis | C4, campos de risco de C2 | mecanismo por perfil no Windows (depende do spike F0.5); API de `run()`; armazenamento e rebaixamento de perfil; perfil mínimo por ferramenta |
| 003 runtime | C3 | eventos e erros do runtime; dono do estado da conversa; injeção de ferramentas em CLI; reconciliação do fallback |
| 004 preview multi-serviço | C7, diagnósticos de C5 | manifesto de serviços; Compose; roteiro de login; overlay sem IPC; obrigatórios de F3 |
| 005 estado e journal | C6 | um banco × um por projeto; formato do journal; granularidade do checkpoint; reconciliação; migração; retenção |
| fora dos 5 | estratégia de código-base | `DECISIONS.md` D-16 diz que o fork Open Lovable é o repositório de desenvolvimento e deixa "pendente: conciliar" com o monorepo Electron do Plano; todos os 50 diretórios da matriz assumem monorepo próprio |

---

## 3. Verificações por script

Comando (script no Apêndice A, salvo como `argon_check.py`; rodado de `C:\Users\lmpra\AppData\Local\Temp\claude\s\936579479145\scratchpad\`):

```
python -I -X utf8 argon_check.py verif
```

Saída, sem edição (exit code 0):

```text
Fontes: D:/IA-Workspace/Claude Desktop/projects/open-lovable/argon/auditoria

==============================================================================
(a) grafo de dependencias entre modulos: ha ciclo?
==============================================================================
modulos: 50 | ids unicos: 50
arestas declaradas (com repeticao): 87 {'impl': 84, 'contrato': 3}
arestas (modulo,dep,tipo) unicas: 87 | pares (modulo,dep) unicos: 86
dependencias para modulo inexistente: nenhuma
  par repetido: M10 -> M06 tipos: ['impl', 'contrato']
ordenacao topologica (todas as arestas): 50/50 ordenados; ciclo: NAO
ordenacao topologica (so impl):          50/50 ordenados; ciclo: NAO
MD declara arestas: 87 | CSV conta: 87 -> OK
arestas na tabela do MD: 87 | iguais as do CSV: True | so no CSV: [] | so no MD: []
ordem topologica do MD: 50 modulos, permutacao completa: True, arestas fora de ordem: nenhuma

==============================================================================
(b) algum modulo depende de modulo de fase POSTERIOR a sua?
==============================================================================
dependencias 'impl' para fase posterior: 0
dependencias 'contrato' para fase posterior (permitidas pela regra do MD, exigem contrato congelado antes): 2
  M22(F2) -> M25(F3)  [tool-broker -> egress-guard]
  M27(F2) -> M29(F3)  [preview-supervisor -> diagnostics]
modulos de fase F1/F2: 19 | fechamento por 'impl' (inclui F0): 20 ['M01', 'M02', 'M03', 'M04', 'M06', 'M07', 'M08', 'M09', 'M10', 'M11', 'M17', 'M22', 'M23', 'M24', 'M26', 'M27', 'M28', 'M33', 'M42', 'M46']
modulos no fechamento com fase > F2: nenhum

arestas que violam a tabela de camadas de ARQUITETURA §2 (camada distinta e nao permitida): 16
  M16[security] -> M06[core]
  M17[security] -> M06[core]
  M18[agent] -> M35[git]
  M26[security] -> M06[core]
  M26[security] -> M07[core]
  M29[preview] -> M06[core]
  M31[visual] -> M02[app]
  M31[visual] -> M04[app]
  M32[visual] -> M02[app]
  M32[visual] -> M24[security]
  M34[data] -> M31[visual]
  M39[ops] -> M35[git]
  M42[ops] -> M07[core]
  M43[ops] -> M01[app]
  M43[ops] -> M06[core]
  M44[ops] -> M04[app]

modulos que dependem direto de M24 process-sandbox: ['M13', 'M22', 'M27', 'M28', 'M32', 'M35', 'M39', 'M48', 'M49'] (ARQUITETURA §1.5: 'so M22 alcanca o mundo')
valores distintos da coluna 'Dependências proibidas' nas 50 linhas: 1
regra global runtime->broker violada: nao | M03->M01: nao | M05->M03: nao | M27->M02: nao

==============================================================================
(c) todo requisito da matriz de rastreabilidade aponta para modulo existente?
==============================================================================
requisitos na matriz: 96 | unicos: 96
requisitos sem modulo (coluna 'Requisitos' da matriz de modulos): nenhum
requisitos em mais de um modulo: nenhum
IDs citados em modulos que nao existem na matriz: nenhum
soma de 'Requisitos (n)': 96 | linhas com n != qtde de IDs listados: nenhuma
modulos com 0 requisitos: 19 de 50

coluna 'Módulo de implementação' da matriz de rastreabilidade: 42 valores distintos; 4 coincidem com algum 'Diretório' da matriz de modulos
  valores que coincidem: ['packages/runtime-local', 'packages/netpolicy', 'apps/admin', 'packages/ui']
  nao coincidem (amostra): ['packages/projects', 'packages/agent/task', 'packages/broker', 'packages/preview', 'packages/git', 'packages/github', 'packages/backends/supabase', 'packages/voice']

fase do requisito = fase do modulo: 68 | requisito vence ANTES de o modulo existir: 0 | modulo antecede o requisito: 28
  (modulo em fase anterior ao requisito: apenas contagem = 28 )
requisitos agendados em F3+ mas hospedados em modulo F0..F2 (21): F-PRV-01(F3@M27) F-PRV-02(F3@M27) F-PRV-03(F3@M27) F-PRV-04(F3@M27) F-PRV-05(F3@M27) F-PRV-06(F3@M27) F-PRV-07(F3@M27) F-PRV-08(F3@M27) F-SYS-01(F5@M07) F-SYS-02(F5@M07) F-SYS-03(F5@M07) F-SYS-04(F5@M07) S03(F3@M24) S04(F3@M28) S10(F5@M33) S22(F7@M10) S24(F3@M27) S25(F3@M28) S29(F3@M24) S31(F12@M42) S32(F5@M33)
requisitos com fase composta 'F2/F7': F-AGT-01 F-AGT-02 F-AGT-03 F-AGT-04 F-AGT-05 F-AGT-06 F-AGT-07 -> modulo ['M22']

==============================================================================
(d) contagens contra os numeros canonicos do Plano §1
==============================================================================
matriz: paridade (Tipo)=64, superioridade=32, total=96 | prefixo F-: 64, prefixo S: 32
JSON counts declarados: {'parity': 64, 'superiority': 32, 'total': 96} | itens reais: 96 {'parity': 64, 'superiority': 32}
matriz de paridade Nexus (fonte do bootstrap): 64 linhas; mesmo conjunto de IDs que os F-* da rastreabilidade: True
modulos: 50 | ids M01..M50 contiguos: True
frameworks: 20 | ids unicos: 20 | homologados: {'NÃO': 20} | fases: {'F3': 8, 'F10': 12}
linhas Supabase: 29 | ferramentas unicas: 29 | por classe: {'leitura': 11, 'escrita local': 4, 'escrita externa': 11, 'irreversível': 3}
  26+3: o CSV nao tem coluna que separe as 3 'auxiliares locais'; classe 'escrita local' = ['SB02', 'SB03', 'SB04', 'SB29']
homologacao de provedores: 30 linhas (ids P01..P30 contiguos: True) | capability matrix: 30 | tipos: {'runtime-delegado': 4, 'sdk': 1, 'api': 20, 'gateway': 2, 'local': 3} | classificacao: {'PENDING': 30}
  4 CLI + 1 SDK + 25 endpoints => CLI=4 SDK=1 resto=25
esforco por fase (Plano §2.1): {'F0': (10, 14), 'F1': (14, 18), 'F2': (30, 40), 'F3': (25, 35), 'F4': (20, 26), 'F5': (16, 22), 'F6': (18, 24), 'F7': (24, 32), 'F8': (30, 40), 'F9': (18, 24), 'F10': (24, 32), 'F11': (20, 26), 'F12': (22, 30)}
soma min/max das 13 fases: 271 / 363 (Plano declara 271–363)
grafo de fases do Plano (§2.2): Grafo: F0→F1→F2; F3←F2; F4←F3; F5←F2; F6←F1; F7←F2; F8←F7; F9←F2; F10←F3,F6; F11←F5; F12←F8,F9,F10,F11.
caminho critico recalculado (minimos): 130  F0→F1→F2→F7→F8→F12
caminho critico recalculado (maximos): 174  F0→F1→F2→F7→F8→F12

grafo de fases DERIVADO das arestas 'impl' entre modulos (+ F12 agregando F8..F11, como no Plano):
  F0  <- -                  | Plano declara <- -
  F1  <- F0                 | Plano declara <- F0
  F2  <- F0,F1              | Plano declara <- F1
  F3  <- F0,F1,F2           | Plano declara <- F2
  F4  <- F1,F2              | Plano declara <- F3
  F5  <- F1,F2,F4           | Plano declara <- F2
  F6  <- F1,F2              | Plano declara <- F1
  F7  <- F1,F2              | Plano declara <- F2
  F8  <- F2,F6              | Plano declara <- F7
  F9  <- F0,F1,F2           | Plano declara <- F2
  F10 <- F2,F3,F6           | Plano declara <- F3,F6
  F11 <- F1,F2,F5,F6        | Plano declara <- F5
  F12 <- F1,F2,F8,F9,F10,F11 | Plano declara <- F8,F9,F10,F11
caminho critico no grafo derivado (minimos): 132  F0→F1→F2→F4→F5→F11→F12
caminho critico no grafo derivado (maximos): 176  F0→F1→F2→F4→F5→F11→F12
pre-requisitos exigidos pelos modulos que o grafo de fases do Plano NAO implica (nem transitivamente): {'F6': ['F2'], 'F11': ['F6'], 'F5': ['F4'], 'F8': ['F6']}
pre-requisitos declarados no Plano sem aresta 'impl' de modulo que os sustente: {'F4': ['F3'], 'F8': ['F7']}

ARQUITETURA §5 (tabela fase->modulos) x coluna Fase da matriz de modulos: 49 modulos citados na §5; divergencias: 6
  M16 auth-oauth           CSV=F6   ARQUITETURA §5=F7
  M21 memory-store         CSV=F11  ARQUITETURA §5=F9
  M24 process-sandbox      CSV=F2   ARQUITETURA §5=F3
  M27 preview-supervisor   CSV=F2   ARQUITETURA §5=F3
  M28 preview-probe        CSV=F2   ARQUITETURA §5=F3
  M47 panel                CSV=P    ARQUITETURA §5=—

==============================================================================
(e) 'phase' vazia no REQUIREMENTS_STATUS.json x fase na matriz de rastreabilidade
==============================================================================
itens com phase vazia: 64 de 96 | por kind: {'parity': 64}
desses, com Fase preenchida na matriz de rastreabilidade: 64 de 64
distribuicao da Fase (matriz) para os itens vazios: {'F1': 7, 'F12': 3, 'F2': 12, 'F2/F7': 7, 'F3': 8, 'F5': 4, 'F6': 12, 'F8': 10, 'F9': 1}
itens com phase preenchida que divergem da matriz: nenhum
mesmo conjunto de IDs (JSON x matriz): True
  painel/inicializar-estado.py:38: paridade = ler_csv("ARGON_NEXUS_MATRIZ_PARIDADE.csv")
  painel/inicializar-estado.py:49: "status": "PENDING", "phase": "", "test": r["Teste de aceite"],
  painel/inicializar-estado.py:53: "status": "PENDING", "phase": r["Fase"], "test": r["Teste de aceite"],
estado de todos os itens: {'PENDING': 96}
itens de paridade cujo 'test' e descricao (nao ID T-F-*): 64 | itens S* cujo 'test' e so ID: 32
existe a pasta de evidencia citada na matriz (auditoria/evidencias): False | existe docs/goal/evidence: True
```

### 3.1 Resultado das verificações pedidas

| | pergunta | resultado | evidência na saída |
|---|---|---|---|
| (a) | o grafo de módulos tem ciclo? | **Não.** 50/50 ordenados com todas as arestas e só com `impl`; 87 arestas = 87 do `.md`; 0 dependência para módulo inexistente; a ordem topológica publicada é válida | bloco (a) |
| (b) | algum módulo depende de módulo de fase posterior? | **Nenhum por `impl`** (0). Dois por **contrato**: M22(F2)→M25(F3) e M27(F2)→M29(F3), permitidos pela regra do grafo, mas exigem contrato congelado antes (§5). O fechamento `impl` de F1/F2 não passa de F2 | bloco (b) |
| (c) | todo requisito aponta para módulo existente? | **Sim, 96/96**, sem órfão, sem duplicado, sem ID fantasma, soma de `Requisitos (n)` = 96. Ressalvas: a coluna "Módulo de implementação" da matriz de rastreabilidade usa 42 caminhos de pacote e só 4 coincidem com "Diretório"; 19 de 50 módulos têm 0 requisito; 21 requisitos são agendados em F3 ou depois e hospedados em módulo F0–F2 | bloco (c) |
| (d) | contagens canônicas | **Batem:** 64+32=96; 50 módulos; 20 frameworks (8 F3 + 12 F10, 0 homologados); 29 linhas Supabase; 30 alvos (4 CLI + 1 SDK + 25), 30 PENDING; esforço 271/363; caminho crítico do Plano 130/174. **Não verificável:** "26 + 3 auxiliares" (o CSV não marca as 3). **Diverge:** o grafo de fases derivado dos módulos dá 132/176 por outro caminho (§5) | bloco (d) |
| (e) | `phase` vazia no JSON | **64 de 96, todos de paridade**; os 64 têm Fase na matriz de rastreabilidade (F1, F2, F2/F7, F3, F5, F6, F8, F9, F12). Os 32 de superioridade estão preenchidos e iguais à matriz. **É defeito do bootstrap**: `painel/inicializar-estado.py:49` grava `"phase": ""` e `:38` lê a paridade do CSV do Nexus (sem coluna Fase); a linha 53 faz o certo para S*. O Goal Master §1.2 manda gerar os 96 da matriz de rastreabilidade | bloco (e) |

---

## 4. Requisitos e aceite

### 4.1 Por fase

Contagem da matriz de rastreabilidade (fase composta `F2/F7` conta em F2). O campo "Gate" da própria matriz vale `PARITY`/`SUPERIORITY` (tipo, não G1..G6), então a coluna de gate abaixo vem de Plano §4 e `RELEASE_GATES`.

| fase | paridade (F-*) | superioridade (S*) | gate | critério de aceite resumido |
|---|---|---|---|---|
| F0 | 0 | 0 | G1 PLAN_READY (fecha) | 5 ADRs revisados por revisor independente; spikes F0.2..F0.7 com log (preview, jail 30 payloads/0 escape, checkpoint+journal com kill -9, isolamento real com negação provada ou indisponibilidade declarada, 1 CLI por protocolo, harness 5 medições); licenças dos 18 repositórios; metas marcadas provisórias (RELEASE_GATES §G1; Goal Master §3). |
| F1 | 7 | 2 | parte de G2 | Monorepo; RPC tipado com capability; SQLite+journal; ProjectStore; logger com redação; CI (lint, test, build, size gate, NOTICE/SBOM); tema básico; chat shell (Goal Master §3 F1). |
| F2 | 19 (inclui 7 com fase composta F2/F7) | 1 | G2 IMPLEMENTATION_READY (fecha) + MV-1 | Os 10 itens de G2: projeto criar/importar/abrir/remover; 100% RPC com schema zod e capability; broker fs/busca/exec + checkpoints + journal; 4 modos no dispatcher; 2 famílias de runtime (1 API + 1 CLI por protocolo); 20 tarefas de referência com taxa registrada; 0 escape na suíte de path; cancelar no meio da escrita sem corromper (kill); custo por tarefa exibido; T1..T4, T11, T13 verdes. Mais as 11 capacidades do MV-1. |
| F3 | 8 | 7 | parte de G3 | Multi-serviço, job object, prontidão tripla, EgressGuard (12 destinos bloqueados), diagnóstico tipado, captura, LRU, órfãos, compose; 8 frameworks obrigatórios homologados (Goal Master §3 F3; FRAMEWORK_ACCEPTANCE FW01..FW08); AC do PREVIEW_ENGINE. |
| F4 | 0 | 1 | parte de G3 | Edição visual: 8 operações em Vite e Next com diff correto; Monaco/diff; desambiguação de repetidos (G3; Goal Master §3 F4). |
| F5 | 4 | 5 | parte de G3 | Timeline, diff semântico, restore multiarquivo; 5 tarefas revertidas byte-a-byte; kill -9 sem corrupção; goal retomado do checkpoint; PRODUCT_GOAL nasce (G3; Goal Master §3 F5). |
| F6 | 12 | 0 | parte de G3 | Git + GitHub + worktree: publicar, conflitar, paralelizar; conectar sem colar token (G3). |
| F7 | 0 | 4 | parte de G3 | 30 alvos declarados; 4 famílias na mesma tarefa; fallback com reconciliação (falha simulada no meio da escrita); 12 testes por alvo e classificação VERIFIED/PARTIAL/UNSUPPORTED/BLOCKED, sem PENDING (G3; Plano §8). |
| F8 | 10 | 1 | parte de G3 | 26 capacidades Supabase com migration com rollback, usuário, storage, functions, secrets; 3 adaptadores integrados (G3; M37/M38). |
| F9 | 1 | 0 | G3 STAGING_READY (fecha) | Anexos, voz (pt-BR), skills (malicioso recusado), MCP externo (hostil contido); G3 inteiro: AC-01..AC-14, 20 frameworks, T5..T10, T12, T14..T18 (RELEASE_GATES §G3). |
| F10 | 0 | 4 | contribui para G4 (sem gate próprio) | Testes Playwright gerados, axe, deploy em 6 alvos com pré-flight, smoke e rollback ensaiado; FW09..FW20 (FRAMEWORK_ACCEPTANCE). |
| F11 | 0 | 4 | contribui para G4 (sem gate próprio) | Orquestração DZ23: 3 subagentes com revisão; goal durável: 3 quedas e retoma (M18/M45). |
| F12 | 3 | 3 | G4 RELEASE_READY + G5 ABSOLUTE_TARGETS (fecham); G6 depois | 64/64 paridade e 32/32 superioridade com evidência; instalador assinado, update e rollback ensaiados, máquina limpa; SBOM/NOTICE; WCAG 2.2 AA; T19..T24; metas G5 (instalador ≤260 MB, startup ≤3,0 s p95, RAM ≤600 MB, 1ª prévia ≤75 s p95, save→repaint ≤400 ms p95). |
| **total** | **64** | **32** | | 96 requisitos |

Conferência: soma = 64 + 32 = 96. A matriz põe 0 requisito em F0, mas `docs/goal/SCOPE_BASELINE.json` grava 2 (S03, S29) para a F0 (achado M9).

### 4.2 Requisitos de MV-1 e G2

**Regra de evidência (única para todas as linhas):** o item só vira PASS com `docs/goal/evidence/<ID>.json` contendo `cmd`, `exit_code`, `stdout` recortado, `artifacts[]` e `at` (Goal Master §2). A matriz de rastreabilidade manda gravar em `auditoria/evidencias/<ID>.json`, pasta que não existe (achado A8); a coluna usa o caminho do Goal Master. Para o MV-1 inteiro, o critério do Plano §5 é: usuário leigo cria uma página, pede mudança de texto, vê no preview, desfaz e volta ao estado anterior, tudo com evidência.

**Grupo A: requisitos agendados em F1/F2 na matriz (29).** A coluna "papel" é leitura minha do texto do Plano §5, do Goal Master §3 F2 e de `RELEASE_GATES` G2; "(!)" marca conflito. Dos 29, **3** ficam fora de MV-1/G2 por texto (F-AGT-05, F-AGT-06, F-AGT-07: anexos e skills são F9) e **4** não têm gatilho textual (F-PRJ-05, F-PRJ-06, F-CHT-08, F-CHT-09).

| ID | requisito | fase | módulo | teste de aceite | papel em MV-1/G2 | evidência |
|---|---|---|---|---|---|---|
| F-PRJ-01 | Criar projeto | F1 | M08 | Projeto novo renderiza preview em ≤ 60s | MV-1 #1-#3, #6; G2 (criar projeto). (!) o teste exige preview, que é M27 (F2). | `docs/goal/evidence/F-PRJ-01.json` |
| F-PRJ-02 | Clonar repositório | F1 | M08 | Clone de repo público com progresso e cancelamento | G2 (importar); Plano §5 adia para depois do MV-1. (!) clone exige git: M35 é F6; só M24 (F2) executa processo. | `docs/goal/evidence/F-PRJ-02.json` |
| F-PRJ-03 | Selecionar projeto | F1 | M08 | Troca 20x sem vazar recurso | G2 (abrir projeto). Teste de 20 trocas sem vazar view/porta envolve preview (M27). | `docs/goal/evidence/F-PRJ-03.json` |
| F-PRJ-04 | Renomear/remover | F1 | M08 | Projeto removido pode ser restaurado | G2 (remover projeto). Lixeira de 30 dias: a retenção é pergunta aberta do ADR-005. | `docs/goal/evidence/F-PRJ-04.json` |
| F-PRJ-05 | Rascunho de projeto | F1 | M08 | Rascunho sobrevive a crash | sem gatilho textual em MV-1/G2. Candidato a adiar. | `docs/goal/evidence/F-PRJ-05.json` |
| F-PRJ-06 | Definir modelo do projeto | F1 | M08 | Trocar modelo no meio da conversa sem perder contexto | sem gatilho textual em MV-1/G2. (!) o teste exige agente (M10, F2). | `docs/goal/evidence/F-PRJ-06.json` |
| F-PRJ-07 | Confiança do projeto | F1 | M08 | Revogar confiança bloqueia execução | pré-requisito lógico de MV-1 #7 (execução). Plano §7: consentimento por projeto antes de executar. | `docs/goal/evidence/F-PRJ-07.json` |
| F-CHT-01 | Iniciar tarefa | F2 | M10 | Tarefa conclui e logs ficam auditáveis | MV-1 #2, #4, #6; G2 (20 tarefas de referência). | `docs/goal/evidence/F-CHT-01.json` |
| F-CHT-02 | Cancelar tarefa | F2 | M10 | Cancelar no meio não corrompe arquivo | G2 (cancelar no meio da escrita sem corromper). Teste de kill. | `docs/goal/evidence/F-CHT-02.json` |
| F-CHT-03 | Fila de tarefas | F2 | M10 | Fila sobrevive a restart | Goal Master §3 F2 (fila). | `docs/goal/evidence/F-CHT-03.json` |
| F-CHT-04 | Modos Conversar/Planejar/Construir | F2 | M10 | Chat não grava arquivo (teste automatizado) | G2 (4 modos no dispatcher). O título lista 3 modos; a implementação lista 4 (+ Revisar). | `docs/goal/evidence/F-CHT-04.json` |
| F-CHT-05 | Aprovação de ação | F2 | M10 | Ação sem aprovação falha com APPROVAL_REQUIRED | Goal Master §3 F2 (aprovação por política); MV-1 #6. Erro APPROVAL_REQUIRED. | `docs/goal/evidence/F-CHT-05.json` |
| F-CHT-06 | Histórico de tarefas | F2 | M10 | Busca encontra tarefa por texto do pedido | pré-requisito lógico de MV-1 #10. | `docs/goal/evidence/F-CHT-06.json` |
| F-CHT-07 | Restaurar tarefa | F2 | M10 | Restaura 5 tarefas em sequência sem perder trabalho | MV-1 #10 (restaurar tarefa). Teste pede 5 tarefas em sequência; MV-1 pede 1. | `docs/goal/evidence/F-CHT-07.json` |
| F-CHT-08 | Sons de comando | F2 | M10 | Desligar som não quebra fluxo | sem gatilho textual em MV-1/G2. Cosmético; candidato a adiar. | `docs/goal/evidence/F-CHT-08.json` |
| F-CHT-09 | Copiar resposta / abrir link | F2 | M10 | Link externo passa por allowlist | sem gatilho textual em MV-1/G2. Link externo passa por allowlist (M25, F3). | `docs/goal/evidence/F-CHT-09.json` |
| F-AGT-01 | Sessão retomável | F2/F7 | M22 | Retomar após restart mantém contexto | Goal Master §3 F2 (sessão retomável). | `docs/goal/evidence/F-AGT-01.json` |
| F-AGT-02 | Streaming de eventos | F2/F7 | M22 | Primeiro token < 2s p95 | Goal Master §3 F2 (streaming); MV-1 #2. Base do contrato de eventos. | `docs/goal/evidence/F-AGT-02.json` |
| F-AGT-03 | Broker de ferramentas | F2/F7 | M22 | Nenhuma escrita fora do projeto em fuzz | MV-1 #6; G2 (broker fs/busca/exec). Fuzz de escrita fora do projeto. | `docs/goal/evidence/F-AGT-03.json` |
| F-AGT-04 | Checkpoints por ferramenta | F2/F7 | M22 | Restauração byte-a-byte | MV-1 #9; G2 (checkpoints + journal). | `docs/goal/evidence/F-AGT-04.json` |
| F-AGT-05 | Anexos | F2/F7 | M22 | PDF/imagem/áudio interpretados | FORA de MV-1/G2: Goal Master §3 e G3 põem anexos em F9. (!) fase composta F2/F7; módulo natural M50 (F9) tem 0 requisitos. | `docs/goal/evidence/F-AGT-05.json` |
| F-AGT-06 | Skills do projeto | F2/F7 | M22 | Skill instalada aparece no prompt e é auditável | FORA de MV-1/G2: skills em F9. (!) fase composta F2/F7; módulo natural M20 (F9) tem 0 requisitos. | `docs/goal/evidence/F-AGT-06.json` |
| F-AGT-07 | Compartilhar skills | F2/F7 | M22 | Sem consentimento, nada sai | FORA de MV-1/G2: skills em F9. (!) fase composta F2/F7; módulo natural M20 (F9) tem 0 requisitos. | `docs/goal/evidence/F-AGT-07.json` |
| F-SET-01 | Configurações | F2 | M09 | Teste de conexão mostra latência e custo | MV-1 #5 (testar conexão). Teste mostra latência e custo. | `docs/goal/evidence/F-SET-01.json` |
| F-SET-02 | Chave própria | F2 | M09 | Chave nunca em texto plano no disco | MV-1 #4, #5 (chave no cofre). Cofre M17 (F2). | `docs/goal/evidence/F-SET-02.json` |
| F-SET-03 | Runtimes | F2 | M09 | Máquina sem Git recebe instrução correta | condicional: MV-1 #4 se o agente for runtime delegado. Só caminho API é viável em F2 (M13 é F7). | `docs/goal/evidence/F-SET-03.json` |
| S19 | Observabilidade de custo/latência/sucesso | F2 | M42 | T-S19 (sem descrição); módulo M42: payload mínimo | G2 (custo por tarefa medido e exibido). | `docs/goal/evidence/S19.json` |
| S20 | i18n + temas + reduced-motion | F1 | M04 | T-S20 (sem descrição); módulo M04: axe 0 séria; contraste AA | MV-1 #1-#2 (tema); i18n completo fica depois (Plano §5). | `docs/goal/evidence/S20.json` |
| S27 | Importação de projeto existente com auditoria | F1 | M08 | T-S27 (sem descrição); módulo M08: importar repo; remover com confirmação | G2 (importar projeto); Plano §5 adia para depois do MV-1. | `docs/goal/evidence/S27.json` |

**Grupo B: requisitos agendados em F3 ou depois que o MV-1/G2 precisa em F2 (9), inferência minha.** A matriz os põe depois do MV-1, mas o módulo que os hospeda é F2 e a capacidade do MV-1 não funciona sem eles. Decisão sugerida: reclassificar para F2 ou reescrever a capacidade (achado A3).

| ID | requisito | fase | módulo | teste de aceite | papel em MV-1/G2 | evidência |
|---|---|---|---|---|---|---|
| F-PRV-01 | Iniciar prévia | F3 | M27 | AC-01..AC-08 do PREVIEW_ENGINE | MV-1 #3, #7; teste de M27 = AC-01..AC-05. Matriz põe em F3; M27 é F2. | `docs/goal/evidence/F-PRV-01.json` |
| F-PRV-02 | Bounds do preview | F3 | M27 | Redimensionar não distorce | MV-1 #3 (bounds do WebContentsView, 30/70). Matriz põe em F3. | `docs/goal/evidence/F-PRV-02.json` |
| F-PRV-03 | Navegar/voltar/recarregar | F3 | M27 | Navegação inválida é rejeitada | MV-1 #8 (recarregar após salvar), parcial. Matriz põe em F3. | `docs/goal/evidence/F-PRV-03.json` |
| F-PRV-05 | Diagnóstico | F3 | M27 | Erro de build resolvido pelo agente sem colar log | AC-03 (erro de compilação em ≤2 s) dentro de AC-01..AC-05. (!) depende de M29, que é F3 (só contrato em F2). | `docs/goal/evidence/F-PRV-05.json` |
| S03 | Isolamento real (processo+fs+rede+credencial) | F3 | M24 | T-S03 (sem descrição); módulo M24: 0 órfão; teto; perfil declarado | G2 (0 escape; perfil declarado) com M24 em F2. Matriz põe em F3; SCOPE_BASELINE põe em F0. | `docs/goal/evidence/S03.json` |
| S04 | Prontidão tripla do dev server | F3 | M28 | T-S04 (sem descrição); módulo M28: inicia sem anúncio | MV-1 #7 (dev server sem anúncio; M28 é F2). Matriz põe em F3. | `docs/goal/evidence/S04.json` |
| S06 | Diagnóstico tipado alimentando o agente | F3 | M29 | T-S06 (sem descrição); módulo M29: erro <2,5s com arquivo | AC-03 via contrato de M29. Matriz põe em F3. | `docs/goal/evidence/S06.json` |
| S10 | Checkpoint robusto e concorrente | F5 | M33 | T-S10 (sem descrição); módulo M33: restore byte-a-byte | MV-1 #9 e G2 (kill no meio da escrita; journal). Matriz põe em F5; M33 é F2. | `docs/goal/evidence/S10.json` |
| F-SYS-02 | Eventos de projeto | F5 | M07 | Renderer nunca perde evento (replay) | contrato de eventos tipado com replay (C5); M06 declara eventos em F1. Matriz põe em F5. | `docs/goal/evidence/F-SYS-02.json` |

**Critérios de G2 que não são requisito da matriz** (não têm ID, precisam de tarefa): 100% dos métodos RPC com schema e capability (M06); modos aplicados no dispatcher; 20 tarefas de referência com taxa de sucesso registrada; suíte de path sem escape (traversal, symlink, junction, TOCTOU); T1..T4, T11, T13 verdes. Evidência: saída do harness em `docs/goal/evidence/`.

---

## 5. Caminho crítico e paralelismo

### 5.1 Dois grafos de fase, duas respostas

O Plano §2.2 define o grafo de fases e dele sai o caminho crítico; o script o reproduziu (130/174). O grafo derivado das arestas `impl` entre módulos (script (d)) não coincide:

| | pré-requisitos | caminho crítico |
|---|---|---|
| **Plano §2.2** | F6←F1; F4←F3; F5←F2; F8←F7; F11←F5; F10←F3,F6 | F0→F1→F2→F7→F8→F12: **130–174** dd |
| **derivado dos módulos** | F6←F2 (M35 usa M24 e M33; M16 usa M17); F4←F2 (M30 usa M22/M27; M31 só F1); F5←F4 (**M34 usa M31**); F8←F6 (M37 usa M16); F11←F5,F6 (M18 usa M45 e M35); F10←F2,F3,F6 | F0→F1→F2→F4→F5→F11→F12: **132–176** dd |

Duas cadeias quase empatadas depois de F2: **F7→F8** (54–72 dd) e **F4→F5→F11** (56–74 dd). Com uma pessoa só manda a soma (271–363); com duas ou mais, as duas cadeias precisam correr em paralelo, e o prazo mínimo é F0+F1+F2 (54–72) + cadeia mais longa + F12 (22–30). Enquanto a divergência não for resolvida (F0.1 / baseline da F0), planeje pelo caso conservador (união das arestas).

### 5.2 O que roda em paralelo depois de F2

| fase | começa quando | observação |
|---|---|---|
| F3 preview e sandbox | F2 fechada | seguro nos dois grafos |
| F7 multiprovedor | F2 fechada | seguro nos dois grafos |
| F9 anexos, voz, skills, MCP | F2 fechada | seguro nos dois grafos |
| F6 git/GitHub | Plano: já após F1; módulos: quando M24 e M33 (F2) existirem | M35 depende de M24 e M33; M16 de M17 |
| F4 edição visual | Plano: após F3; módulos: após F2 | M30 depende de M22/M27 (F2), M31 só de F1: a ordem F3→F4 não tem sustentação nas arestas |
| F5 histórico/goal | Plano: após F2; módulos: após F2 **e F4** | M34 depende de M31 (editor/diff, F4); M45 só de M07/M33 e pode começar já |
| F8 backends | Plano: após F7; módulos: após F6 | M37 depende de M16 (F6); M38 só de M17 e M26 (poderia começar já após F2); nenhum dos dois depende de runtime (M12–M15) |
| F10 testes/deploy | F3 e F6 fechadas | acordo nos dois grafos |
| F11 orquestração | Plano: após F5; módulos: após F5 e F6 | M18 depende de M35 (git) |
| F12 | F8, F9, F10, F11 | agregador de release; F4 não é predecessor de ninguém no Plano §2.2 (o §2.5 diz "F12 ← todas") |

### 5.3 Interfaces a congelar antes de abrir faixas paralelas

Cada item é ponto de colisão (todas as faixas escrevem nele) ou dependência de contrato entre faixas. Dono = módulo; ADR = onde a decisão nasce.

| # | interface | dono | ADR | quem consome em paralelo |
|---|---|---|---|---|
| 1 | registro de métodos RPC, geração do preload, envelope de erro, capability | M06/M02 | 001 | todas as faixas (cada uma adiciona métodos: regra de um arquivo de domínio por faixa) |
| 2 | barramento de eventos tipado com replay | M06 | 001 | F3 (diagnóstico), F4, F6, F10 |
| 3 | `ToolDef`/`ToolResult`, registro e auditoria de ferramentas | M22 | 001/002 | F3 (exec/preview), F4 (apply visual), F6 (git), F8 (~29 ferramentas Supabase), F9 (MCP/skills) |
| 4 | contrato de runtime e descritor de capacidades | M10/M11/M15 | 003 | F7 (4 famílias), F11 |
| 5 | `resolve/openSafe`, `run/killTree`, `allow/check` e perfil | M23/M24/M25 | 002 | F3, F6 (git é processo), F7 (CLI), F9 (voz), F10 |
| 6 | `decide/grant` e taxonomia de risco | M26 | 002 | F8 (classes de risco), F10 (deploy) |
| 7 | `create/restore` e tipos de registro do journal | M33/M07 | 005 | F5, F6, F11 |
| 8 | esquema do banco e política de migração | M07 | 005 | quem adicionar tabela: F5, F7, F8, F9, F11 |
| 9 | manifesto de serviço e diagnóstico tipado | M27/M28/M29 | 004 | F3, F4, F10 |
| 10 | `put/get/rotate/redact` do cofre | M17 | 002 | F6 (M16), F7, F8 |
| 11 | slots de painel do renderer (Código, Banco, Terminal, Logs, Git, Testes, Segurança, Deploy; `UI_UX` §1), namespaces i18n, tokens | M03/M04 | nenhum ADR (proposta) | F3, F4, F6, F8, F10 |

Pontos de colisão de arquivo (derivados dos diretórios): `packages/shared` (M06), `apps/desktop/src/main/broker` (M22) e `.../main/state` (M07) recebem escrita de várias faixas; o resto da árvore já tem um diretório por módulo e serve de mapa de propriedade.

---

## 6. Achados

Ordenados por impacto. Linhas são as dos arquivos lidos hoje. Códigos: A = alto, M = médio, B = baixo.

| # | achado | evidência | sugestão |
|---|---|---|---|
| A1 | **O grafo de fases do Plano não é derivável do grafo de módulos.** Quatro pré-requisitos exigidos por módulos faltam no Plano (F6←F2, F8←F6, F11←F6, F5←F4) e dois do Plano não têm aresta que os sustente (F4←F3, F8←F7). Contradiz a "correção V3.2.1" de Plano:146 ("F5 depende de F2, não de F4"): M34 depende de M31 (F4). O caminho crítico muda de F7→F8 para F4→F5→F11. Causa: `FASE_DEPS` é digitado à mão em `gerar-arquitetura.py:25-27` e nunca comparado com as arestas | script (d); matriz de módulos linhas 35-36, 38, 19; Plano:137-146; `gerar-arquitetura.py:25-27,189` | derivar `FASE_DEPS` das arestas `impl` no gerador e falhar quando divergir |
| A2 | **G2 exige 1 runtime CLI por protocolo em F2, e M13 runtime-cli é F7.** O MV-1 aceita "delegado OU API", o G2 e o Goal Master não | `RELEASE_GATES.md:39`; Goal Master:180; matriz de módulos linha 14; Plano §5 cap. 4 | mover M13 (e `createRuntime` CLI mínimo) para F2 ou reduzir o G2 a "1 API + contrato CLI provado no spike F0.6" |
| A3 | **Requisitos do preview estão em F3, mas o MV-1 (F2) precisa do preview.** F-PRV-01..08 (F3) vivem em M27 (F2); o script lista 21 requisitos F3+ em módulos F0–F2. F-PRJ-01 (F1) tem teste "renderiza preview em ≤ 60 s", que M08 (F1) não pode cumprir | script (c); matriz de rastreabilidade linhas 25-32 e 2; matriz de módulos linha 28 | reclassificar F-PRV-01/02/03 e S04 para F2; mover o teste de F-PRJ-01 para F2 |
| A4 | **M27 declara "AC-01..AC-05 (MV-1)" mas AC-03 e AC-05 dependem de módulos F3.** AC-03 (erro de compilação com arquivo e linha em ≤2 s) é M29; AC-05 (egress, 100% das requisições fora da allowlist negadas) é M25; M27 só depende de M29 por contrato e de M25 em nada | matriz de módulos linha 28; `PREVIEW_ENGINE_V3.md:104-108`; script (b) | trocar para AC-01, AC-02, AC-04 em F2 ou antecipar o mínimo de M29/M25 |
| A5 | **G3 ("fim da F9") exige 20 frameworks homologados, mas FW09..FW20 são F10 e o Preview Engine os chama de "opcional".** G5 e a definição de pronto os exigem (20); Goal Master diz 8 obrigatórios em F3, o Preview Engine lista 9 (inclui Compose em F3) e FW19 (Compose) é F10 | `RELEASE_GATES.md:53,101`; `FRAMEWORK_ACCEPTANCE.csv:10-21`; `PREVIEW_ENGINE_V3.md:70-78`; Goal Master:185,279 | decidir o conjunto obrigatório de cada gate e alinhar fase, tabela e gate |
| A6 | **Bootstrap do estado deixou 64 itens de paridade sem fase** (confirmado). Impede baseline por fase (`SCOPE_BASELINE.json`) e quebra a regra do Goal Master de gerar das 96 linhas da matriz de rastreabilidade | script (e); `inicializar-estado.py:38,49,53`; Goal Master:59-60 | ler `Fase` da rastreabilidade pelo ID; regerar sem apagar progresso (hoje tudo é PENDING) |
| A7 | **Código-base em disputa.** D-16 adota o fork Open Lovable como repositório de desenvolvimento e deixa "pendente: conciliar" com o monorepo Electron do Plano; os 50 diretórios e a árvore assumem monorepo novo | `docs/goal/DECISIONS.md:108-114`; `ARGON_PROJECT_TREE.txt` | decisão do proprietário antes de F1; reflete em todos os diretórios |
| A8 | **Evidência e teste sem definição.** A matriz manda gravar em `auditoria/evidencias/<ID>.json` (pasta inexistente) e o Goal Master em `evidence/<ID>.json`. Os IDs `T-F-*` e `T-S*` não são definidos em lugar nenhum; o JSON guarda a descrição do Nexus para os 64 de paridade e só o ID para os 32 de superioridade, enquanto o Goal Master mostra `"test":"T-F-PRJ-01"` | script (e); Goal Master:53-56,152; matriz de rastreabilidade coluna "Artefato de evidência" | um arquivo de definição de testes por ID; um único caminho de evidência |
| A9 | **Caminho crítico em 3 versões vivas.** Plano V3.2: F0→F1→F2→F7→F8→F12 (130–174). Goal Master V3.2: F0..F5,F12. Gerador/painel/status/validação: F0→F1→F2→F3→F4→F5→F11→F12 (157–211), este último marcado PASS. `GOAL_STATE.json` já foi corrigido para 130–174 e regerar o estado o desfaz | Goal Master:46; `inicializar-estado.py:82-83`; `gerar-painel.py:757`; `ARGON_PROJECT_STATUS.md:56`; `ARGON_VALIDACAO_DOCUMENTAL_FINAL.md:26,39` | atualizar scripts e documentos; resolver A1 antes |
| M1 | **G2 pede T1..T4, T11, T13 verdes; o harness (M48) é F3** | `RELEASE_GATES.md:44`; matriz de módulos linha 49 | puxar o subconjunto do harness para F2 |
| M2 | **F-AGT-05/06/07 (anexos, skills, compartilhar skills) estão em M22 com fase "F2/F7"**, enquanto M50 e M20 (F9) têm 0 requisito e o Goal Master e G3 põem esses itens em F9; "F7" não é explicado | matriz de rastreabilidade linhas 22-24; matriz de módulos linhas 21 e 51; Goal Master:199; `RELEASE_GATES.md:61` | mover os 3 para M50/M20 e F9; trocar "F2/F7" por uma fase |
| M3 | **Requisitos de F1 com teste que exige módulo posterior:** F-PRJ-01 (preview, F2), F-PRJ-02 (clone, git M35 é F6), F-PRJ-06 (agente, F2), F-PRJ-07 (execução, M24 é F2) | script (c) e texto dos testes no JSON | alinhar fase do requisito à do módulo que o prova |
| M4 | **16 arestas violam a tabela de camadas** de `ARQUITETURA §2` e o princípio 4 ("M17 e M23–M26 não dependem de módulo de produto"; M26→M07), e 9 módulos dependem direto de M24 contra o princípio 5 ("só M22 alcança o mundo") | script (b); `ARQUITETURA.md:15-18,26-40` | ou corrigir as arestas, ou corrigir a tabela (ADR-001/002). A checagem de camada é minha, de leitura (ver §7) |
| M5 | **Coluna "Dependências proibidas" é um texto fixo** (1 valor nas 50 linhas) e o gerador só checa inexistência, fase `impl` e ciclo; regras de `§7` e a fronteira por camada não são verificadas | script (b); `gerar-arquitetura.py:211`; `ARQUITETURA.md:134-140` | codificar regras por módulo e checar |
| M6 | **Três vocabulários de pacote:** rastreabilidade (`packages/projects`, `packages/broker`, 42 valores, 4 coincidem), Plano §6 (`broker-core`, `preview-core`, `runtime-contract`, `sandbox-contract`) e matriz de módulos (`apps/desktop/src/main/...`, `packages/sandbox/path`) | script (c); Plano:267-271 | adotar o diretório da matriz de módulos e regerar |
| M7 | **Playwright do MV-1 (cap. 11) não tem módulo** (M40 é F10) | Plano:253; matriz de módulos linha 41 | declarar o harness E2E como infraestrutura de F1/F2 |
| M8 | **Contagem de ferramentas do broker:** M22 ~70, F-AGT-03 ~60 em 8 domínios, referência Nexus 42; nenhuma lista | matriz de módulos linha 23; `ARGON_NEXUS_MATRIZ_PARIDADE.csv:20`; `ARGON_NEXUS_MAPA_MCP.json` (`total_tools`) | enumerar no ADR-001/002 |
| M9 | **S03 e S29 em três fases:** F0 no `SCOPE_BASELINE.json` (requisitos: 2), F3 na rastreabilidade, F2 no módulo M24 | `docs/goal/SCOPE_BASELINE.json:8-9`; matriz de rastreabilidade linhas 68 e 94 | uma só fase |
| M10 | **"7 spikes" (Plano, Goal Master, CHANGELOG, VALIDACAO) × 6 listados (F0.2..F0.7) e "6 spikes" no G1**; F0.8 é revalidação | Plano:183-194; Goal Master:170; `RELEASE_GATES.md:21`; `ARGON_VALIDACAO_DOCUMENTAL_FINAL.md:40`; `ARGON_CHANGELOG_V3.1_V3.2.md:25` | corrigir para 6 |
| M11 | **F-SYS-02 (event bus tipado com replay) em F5**, mas M06 declara eventos em F1 e o streaming é F2 | matriz de rastreabilidade linha 63; matriz de módulos linha 7 | antecipar o contrato (C5) |
| M12 | **`ARQUITETURA §5` diverge do CSV em 5 módulos:** M16 (F7×F6), M21 (F9×F11), M24, M27, M28 (F3×F2) | script (d); `ARQUITETURA.md:80-94` | o gerador deve emitir a tabela §5 |
| M13 | **Plano §2.3 chama F7 e F8 de "fora do crítico" enquanto §2.2 os põe nele**, e a nota de :160-161 diz que F5 "permanece no caminho crítico", contra :146 | Plano:141,149-161 | reescrever §2.3 |
| M14 | M10 declara M06 duas vezes (impl e contrato): 87 arestas, 86 pares | script (a); matriz de módulos linha 11 | remover uma |
| B1 | Referências de versão velhas: Plano V3.2 diz "Goal Master V3.1 é o documento executável" e termina como "V3.1 FINAL"; Goal Master V3.2 remete a "Plano V3.1 §5" | Plano:367,370; Goal Master:181,304 | corrigir texto |
| B2 | `FRAMEWORK_ACCEPTANCE`: detecção "package.json/lockfile + assinatura de arquivo" repetida para FastAPI, Django, Flask, Laravel, Go, Rust, .NET (sem `package.json`) | `FRAMEWORK_ACCEPTANCE.csv:13-19` | detecção por stack |
| B3 | "26 + 3 auxiliares" do Supabase não é verificável: 29 linhas, nenhuma coluna marca as 3; 4 linhas "escrita local" | script (d) | marcar a coluna |
| B4 | Cronologia de decisões invertida: D-15 (12:10) fica depois de D-17 (11:48) que a supera; `GOAL_STATE.json` mudou durante esta análise (lido com `granted=false`, relido com `granted=true`, D-17) | `DECISIONS.md:96-97,116-117`; `GOAL_STATE.json:5-14` | ordenar e datar |
| B5 | "Preview mínimo" dentro da F1 (Plano e Goal Master) sem módulo F1 que o faça (M27/M28 são F2) | Plano:261; Goal Master:176 | tirar de F1 |

---

## 7. O que NÃO foi verificado

- **Semântica do vínculo requisito→módulo.** Conferi que existe, é único e que as somas fecham, não que F-PRV-08 pertença de fato a M27 ou F-AGT-03 a M22.
- **Papel de cada requisito no MV-1/G2** (tabelas do §4.2): leitura minha, não afirmação dos documentos; só as capacidades #1..#11 e os 10 itens de G2 são literais.
- **Checagem de camadas** (§6 M4): usei uma transcrição minha da tabela de `ARQUITETURA §2` (dicionário `perm` no script; "visual" lido como preview + M22). Uma leitura diferente da tabela muda o número de 16.
- **Grafo derivado de fases:** só arestas `impl` entre módulos de fases diferentes; F12 recebe F8..F11 como no Plano porque nenhum módulo sustenta essa aresta.
- **Lanes e interfaces a congelar** (§5.2/5.3): proposta de análise, não está nos documentos.
- **Números só lidos, não contados por script:** 24 ameaças (T1..T24), 14 critérios AC, 12 testes por alvo (360 verificações), 86 tarefas, 14 entregáveis V3, 18 repositórios da matriz OSS, 39 linhas da matriz OSS, 12 fluxos críticos de G4. `ARGON_OSS_REUSE_MATRIX.csv`, `ARGON_BENCHMARK_PROTOCOL.md`, `ARGON_EXTERNAL_DEPENDENCIES.md`, `ARGON_PROVIDER_CAPABILITY_MATRIX.csv` (só a contagem de 30 linhas), a matriz competitiva e os demais `NEXUS_*` não foram analisados.
- **Integridade:** não rodei `painel/verificar-integridade.py` nem `validar-tudo.py`; não conferi o manifesto SHA-256. Os arquivos foram lidos como estavam; `GOAL_STATE.json` e `DECISIONS.md` mudaram durante a análise.
- **Consequência de geração:** não alterei `gerar-arquitetura.py` nem regerei nada; as sugestões da §6 não foram aplicadas nem testadas.
- **Assinaturas de interface:** não existem nas fontes (só nomes); nenhum contrato foi conferido contra código, porque não há código.
- **Estado de execução:** nada do produto foi executado; todos os 96 itens seguem `PENDING` no JSON (verificado) e este documento não muda isso.

---

## Apêndice A · script de verificação (`argon_check.py`)

Salve como `argon_check.py` e rode `python -I -X utf8 argon_check.py verif` (verificações) e `python -I -X utf8 argon_check.py tabelas` (tabelas das §1 e §4). Só lê as fontes; o único caminho absoluto é `BASE`.

<details><summary>código completo (393 linhas)</summary>

```python
# -*- coding: utf-8 -*-
"""Verificacoes do mapa de modulos/contratos/requisitos do ARGON (somente leitura das fontes).
Uso:  python -I -X utf8 argon_check.py verif | tabelas
"""
import csv, json, re, sys, collections, pathlib

BASE = pathlib.Path(r"D:/IA-Workspace/Claude Desktop/projects/open-lovable/argon")
AUD, GOAL, PAINEL = BASE / "auditoria", BASE / "docs" / "goal", BASE / "painel"


def csvr(nome):
    with open(AUD / nome, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f, delimiter=";"))


def txt(p):
    return (AUD / p).read_text(encoding="utf-8-sig")


def rk(f):
    m = re.fullmatch(r"F(\d+)", f.strip())
    return int(m.group(1)) if m else None


MODS = csvr("ARGON_MODULE_RESPONSIBILITY_MATRIX.csv")
TR = csvr("ARGON_REQUIREMENTS_TRACEABILITY_MATRIX.csv")
FW = csvr("ARGON_FRAMEWORK_ACCEPTANCE.csv")
SB = csvr("ARGON_SUPABASE_CAPABILITY_TRACE.csv")
PH = csvr("ARGON_PROVIDER_HOMOLOGATION.csv")
PC = csvr("ARGON_PROVIDER_CAPABILITY_MATRIX.csv")
NP = csvr("ARGON_NEXUS_MATRIZ_PARIDADE.csv")
STATUS = json.load(open(GOAL / "REQUIREMENTS_STATUS.json", encoding="utf-8-sig"))
MOD = {m["ID"]: m for m in MODS}
PHASE = {m["ID"]: rk(m["Fase"]) for m in MODS}
KDEP = "Depende de (tipo)"


def edges():
    out = []
    for m in MODS:
        for d, t in re.findall(r"(M\d{2}):(\w+)", m[KDEP]):
            out.append((m["ID"], d, t))
    return out


EDGES = edges()


def kahn(nodes, es):
    indeg = {n: 0 for n in nodes}
    adj = collections.defaultdict(set)
    for a, b in es:  # a depende de b  => b antes de a
        if a not in adj[b]:
            adj[b].add(a)
            indeg[a] += 1
    q = sorted(n for n in nodes if indeg[n] == 0)
    order = []
    while q:
        n = q.pop(0)
        order.append(n)
        for x in sorted(adj[n]):
            indeg[x] -= 1
            if indeg[x] == 0:
                q.append(x)
    return order, [n for n in nodes if n not in order]


def h(t):
    print("\n" + "=" * 78 + "\n" + t + "\n" + "=" * 78)


def longest(graph, w):
    """graph: fase -> lista de pre-requisitos; w: fase -> peso. Devolve (custo, caminho)."""
    memo = {}

    def f(n):
        if n in memo:
            return memo[n]
        best = (0, [])
        for p in graph.get(n, []):
            c, path = f(p)
            if c > best[0]:
                best = (c, path)
        memo[n] = (best[0] + w[n], best[1] + [n])
        return memo[n]

    return max((f(n) for n in graph), key=lambda x: x[0])


def efforts():
    t = txt("ARGON_PLANO_MASTER_V3.2_FINAL.txt")
    sec = t.split("2.1 Esforço por fase")[1].split("TOTAL")[0]
    mn, mx = {}, {}
    for m in re.finditer(r"^\s+(F\d+)\s+.*?\.{2,}\s*(\d+)–(\d+)\s*$", sec, re.M):
        mn[m.group(1)], mx[m.group(1)] = int(m.group(2)), int(m.group(3))
    return mn, mx, t


def plano_graph(t):
    i = t.index("Grafo:")
    linha = " ".join(x.strip() for x in t[i:].split("\n\n")[0].splitlines())
    g = collections.defaultdict(list)
    for dst, srcs in re.findall(r"(F\d+)←([F\d,]+)", linha):
        g[dst] += srcs.split(",")
    for cadeia in re.findall(r"F\d+(?:→F\d+)+", linha):
        nos = cadeia.split("→")
        for a, b in zip(nos, nos[1:]):
            g[b].append(a)
    for i in range(13):
        g.setdefault(f"F{i}", [])
    return {k: sorted(set(v), key=lambda s: int(s[1:])) for k, v in g.items()}, linha.strip()


def derived_graph():
    g = collections.defaultdict(set)
    for a, b, t in EDGES:
        if t == "impl" and PHASE[a] is not None and PHASE[b] is not None and PHASE[a] != PHASE[b]:
            g[f"F{PHASE[a]}"].add(f"F{PHASE[b]}")
    for i in range(13):
        g.setdefault(f"F{i}", set())
    return {k: sorted(v, key=lambda s: int(s[1:])) for k, v in g.items()}


def derived_graph_com_release():
    g = {k: set(v) for k, v in derived_graph().items()}
    g["F12"] |= {"F8", "F9", "F10", "F11"}  # G4 agrega as fases (Plano §2.2/§2.5); nao ha aresta de modulo que a sustente
    return {k: sorted(v, key=lambda s: int(s[1:])) for k, v in g.items()}


def req_phase_min(s):
    return min(int(x) for x in re.findall(r"F(\d+)", s))


def req_to_module():
    r2m = collections.defaultdict(list)
    for m in MODS:
        for rid in m["Requisitos"].split():
            r2m[rid].append(m["ID"])
    return r2m


# ----------------------------------------------------------------------------------------
def verif():
    print("Fontes:", AUD.as_posix())
    # ---------------- (a)
    h("(a) grafo de dependencias entre modulos: ha ciclo?")
    nodes = [m["ID"] for m in MODS]
    print("modulos:", len(nodes), "| ids unicos:", len(set(nodes)))
    tipos = collections.Counter(t for _, _, t in EDGES)
    print("arestas declaradas (com repeticao):", len(EDGES), dict(tipos))
    uniq = {(a, b, t) for a, b, t in EDGES}
    pares = {(a, b) for a, b, t in EDGES}
    print("arestas (modulo,dep,tipo) unicas:", len(uniq), "| pares (modulo,dep) unicos:", len(pares))
    desconhecidos = [(a, b) for a, b, _ in EDGES if b not in MOD]
    print("dependencias para modulo inexistente:", desconhecidos or "nenhuma")
    rep = [(a, b) for (a, b), c in collections.Counter((a, b) for a, b, _ in EDGES).items() if c > 1]
    for a, b in rep:
        print("  par repetido:", a, "->", b, "tipos:", [t for x, y, t in EDGES if (x, y) == (a, b)])
    ordem_all, resto_all = kahn(nodes, [(a, b) for a, b, _ in EDGES])
    ordem_impl, resto_impl = kahn(nodes, [(a, b) for a, b, t in EDGES if t == "impl"])
    print("ordenacao topologica (todas as arestas): %d/%d ordenados; ciclo: %s" % (len(ordem_all), len(nodes), resto_all or "NAO"))
    print("ordenacao topologica (so impl):          %d/%d ordenados; ciclo: %s" % (len(ordem_impl), len(nodes), resto_impl or "NAO"))
    md = txt("ARGON_MODULE_DEPENDENCY_GRAPH.md")
    m = re.search(r"\*\*Arestas:\*\* (\d+)", md)
    print("MD declara arestas:", m.group(1), "| CSV conta:", len(EDGES), "->", "OK" if int(m.group(1)) == len(EDGES) else "DIVERGE")
    mdedges = set()
    for lin in md.splitlines():
        mm = re.match(r"\| (M\d{2}) \| [^|]+ \| ([^|]+) \| (\w+) \|", lin)
        if mm:
            for d, t in re.findall(r"(M\d{2}) \((\w+)\)", mm.group(2)):
                mdedges.add((mm.group(1), d, t))
    print("arestas na tabela do MD:", len(mdedges), "| iguais as do CSV:", mdedges == uniq,
          "| so no CSV:", sorted(uniq - mdedges), "| so no MD:", sorted(mdedges - uniq))
    seq = re.search(r"```\n(M06 → .*?)\n```", md, re.S).group(1).split(" → ")
    pos = {n: i for i, n in enumerate(seq)}
    viol = [(a, b) for a, b, _ in EDGES if pos[b] > pos[a]]
    print("ordem topologica do MD: %d modulos, permutacao completa: %s, arestas fora de ordem: %s"
          % (len(seq), sorted(seq) == sorted(nodes), viol or "nenhuma"))

    # ---------------- (b)
    h("(b) algum modulo depende de modulo de fase POSTERIOR a sua?")
    v_impl = [(a, PHASE[a], b, PHASE[b]) for a, b, t in EDGES if t == "impl" and PHASE[a] is not None and PHASE[b] is not None and PHASE[b] > PHASE[a]]
    v_ctr = [(a, PHASE[a], b, PHASE[b]) for a, b, t in EDGES if t == "contrato" and PHASE[a] is not None and PHASE[b] is not None and PHASE[b] > PHASE[a]]
    print("dependencias 'impl' para fase posterior:", len(v_impl))
    for a, pa, b, pb in v_impl:
        print("  %s(F%d) -> %s(F%d)" % (a, pa, b, pb))
    print("dependencias 'contrato' para fase posterior (permitidas pela regra do MD, exigem contrato congelado antes):", len(v_ctr))
    for a, pa, b, pb in v_ctr:
        print("  %s(F%d) -> %s(F%d)  [%s -> %s]" % (a, pa, b, pb, MOD[a]["Módulo"], MOD[b]["Módulo"]))
    # fechamento do MV-1
    base = {m["ID"] for m in MODS if PHASE[m["ID"]] in (1, 2)}
    clo, pend = set(base), list(base)
    while pend:
        x = pend.pop()
        for a, b, t in EDGES:
            if a == x and t == "impl" and b not in clo:
                clo.add(b)
                pend.append(b)
    print("modulos de fase F1/F2:", len(base), "| fechamento por 'impl' (inclui F0):", len(clo), sorted(clo))
    print("modulos no fechamento com fase > F2:", [x for x in clo if (PHASE[x] or 0) > 2] or "nenhum")
    # regras de camada
    perm = {"app": {"core", "agent", "security", "preview", "ops"}, "core": {"security", "data"}, "security": set(),
            "runtime": {"security", "core"}, "agent": {"core", "runtime", "security"}, "preview": {"security"},
            "visual": {"preview", "core"}, "data": {"core", "security"}, "git": {"security", "data"},
            "backend": {"security", "ops"}, "ops": {"security", "quality"}, "quality": {"preview", "security"}, "docs": set()}
    lay = {m["ID"]: m["Camada"] for m in MODS}
    vl = [(a, lay[a], b, lay[b]) for a, b, _ in EDGES if lay[a] != lay[b] and lay[b] not in perm[lay[a]]]
    vl = sorted(set(vl))
    print("\narestas que violam a tabela de camadas de ARQUITETURA §2 (camada distinta e nao permitida): %d" % len(vl))
    for a, la, b, lb in vl:
        print("  %s[%s] -> %s[%s]" % (a, la, b, lb))
    m24 = sorted({a for a, b, _ in EDGES if b == "M24"})
    print("\nmodulos que dependem direto de M24 process-sandbox:", m24, "(ARQUITETURA §1.5: 'so M22 alcanca o mundo')")
    ft = collections.Counter(m["Dependências proibidas"] for m in MODS)
    print("valores distintos da coluna 'Dependências proibidas' nas 50 linhas:", len(ft))
    runtime_to_broker = [(a, b) for a, b, _ in EDGES if lay[a] == "runtime" and b == "M22"]
    print("regra global runtime->broker violada:", runtime_to_broker or "nao",
          "| M03->M01:", [(a, b) for a, b, _ in EDGES if (a, b) == ("M03", "M01")] or "nao",
          "| M05->M03:", [(a, b) for a, b, _ in EDGES if (a, b) == ("M05", "M03")] or "nao",
          "| M27->M02:", [(a, b) for a, b, _ in EDGES if (a, b) == ("M27", "M02")] or "nao")

    # ---------------- (c)
    h("(c) todo requisito da matriz de rastreabilidade aponta para modulo existente?")
    ids = [r["Req ID"] for r in TR]
    r2m = req_to_module()
    sem = [i for i in ids if i not in r2m]
    dup = {i: ms for i, ms in r2m.items() if len(ms) > 1}
    fantasma = [i for i in r2m if i not in ids]
    print("requisitos na matriz:", len(ids), "| unicos:", len(set(ids)))
    print("requisitos sem modulo (coluna 'Requisitos' da matriz de modulos):", sem or "nenhum")
    print("requisitos em mais de um modulo:", dup or "nenhum")
    print("IDs citados em modulos que nao existem na matriz:", fantasma or "nenhum")
    soma = sum(int(m["Requisitos (n)"]) for m in MODS)
    incons = [(m["ID"], m["Requisitos (n)"], len(m["Requisitos"].split())) for m in MODS if int(m["Requisitos (n)"]) != len(m["Requisitos"].split())]
    print("soma de 'Requisitos (n)':", soma, "| linhas com n != qtde de IDs listados:", incons or "nenhuma")
    print("modulos com 0 requisitos:", len([m for m in MODS if m["Requisitos (n)"] == "0"]), "de", len(MODS))
    dirs = {m["Diretório"] for m in MODS}
    alvo = collections.Counter(r["Módulo de implementação"] for r in TR)
    casa = [p for p in alvo if p in dirs]
    print("\ncoluna 'Módulo de implementação' da matriz de rastreabilidade: %d valores distintos; %d coincidem com algum 'Diretório' da matriz de modulos" % (len(alvo), len(casa)))
    print("  valores que coincidem:", casa)
    print("  nao coincidem (amostra):", [p for p in alvo if p not in dirs][:8])
    # fase do requisito x fase do modulo
    antes, depois, iguais = [], [], 0
    for r in TR:
        mid = r2m[r["Req ID"]][0]
        pr, pm = req_phase_min(r["Fase"]), PHASE[mid]
        if pr < pm:
            antes.append((r["Req ID"], r["Fase"], mid, "F%d" % pm))
        elif pr > pm:
            depois.append((r["Req ID"], r["Fase"], mid, "F%d" % pm))
        else:
            iguais += 1
    print("\nfase do requisito = fase do modulo: %d | requisito vence ANTES de o modulo existir: %d | modulo antecede o requisito: %d" % (iguais, len(antes), len(depois)))
    for x in antes:
        print("  antes:", x)
    print("  (modulo em fase anterior ao requisito: apenas contagem =", len(depois), ")")
    tens = [(r["Req ID"], r["Fase"], r2m[r["Req ID"]][0], "F%d" % PHASE[r2m[r["Req ID"]][0]]) for r in TR if req_phase_min(r["Fase"]) > 2 and PHASE[r2m[r["Req ID"]][0]] <= 2]
    print("requisitos agendados em F3+ mas hospedados em modulo F0..F2 (%d):" % len(tens), " ".join("%s(%s@%s)" % (a, b, c) for a, b, c, d in tens))
    tens2 = [(r["Req ID"], r["Fase"], r2m[r["Req ID"]][0], "F%d" % PHASE[r2m[r["Req ID"]][0]]) for r in TR if "/" in r["Fase"]]
    print("requisitos com fase composta 'F2/F7':", " ".join(a for a, *_ in tens2), "-> modulo", sorted({c for _, _, c, _ in tens2}))

    # ---------------- (d)
    h("(d) contagens contra os numeros canonicos do Plano §1")
    pa = [r for r in TR if r["Tipo"] == "PARITY_REQUIRED"]
    su = [r for r in TR if r["Tipo"] == "SUPERIORITY_REQUIRED"]
    print("matriz: paridade (Tipo)=%d, superioridade=%d, total=%d | prefixo F-: %d, prefixo S: %d"
          % (len(pa), len(su), len(TR), sum(r["Req ID"].startswith("F-") for r in TR), sum(re.fullmatch(r"S\d\d", r["Req ID"]) is not None for r in TR)))
    print("JSON counts declarados:", STATUS["counts"], "| itens reais:", len(STATUS["items"]),
          dict(collections.Counter(i["kind"] for i in STATUS["items"])))
    print("matriz de paridade Nexus (fonte do bootstrap): %d linhas; mesmo conjunto de IDs que os F-* da rastreabilidade: %s"
          % (len(NP), {r["Nexus Feature ID"] for r in NP} == {r["Req ID"] for r in pa}))
    print("modulos:", len(MODS), "| ids M01..M50 contiguos:", [m["ID"] for m in MODS] == ["M%02d" % i for i in range(1, 51)])
    print("frameworks:", len(FW), "| ids unicos:", len({r["ID"] for r in FW}), "| homologados:", dict(collections.Counter(r["Homologado"] for r in FW)),
          "| fases:", dict(collections.Counter(r["Fase"] for r in FW)))
    print("linhas Supabase:", len(SB), "| ferramentas unicas:", len({r["Ferramenta"] for r in SB}),
          "| por classe:", dict(collections.Counter(r["Classe de risco"] for r in SB)))
    print("  26+3: o CSV nao tem coluna que separe as 3 'auxiliares locais'; classe 'escrita local' =",
          [r["ID"] for r in SB if r["Classe de risco"] == "escrita local"])
    print("homologacao de provedores:", len(PH), "linhas (ids P01..P30 contiguos: %s)" % ([r["ID"] for r in PH] == ["P%02d" % i for i in range(1, 31)]),
          "| capability matrix:", len(PC), "| tipos:", dict(collections.Counter(r["Tipo"] for r in PH)),
          "| classificacao:", dict(collections.Counter(r["Classificação"] for r in PH)))
    cli = sum(r["Tipo"] == "runtime-delegado" for r in PH); sdk = sum(r["Tipo"] == "sdk" for r in PH)
    print("  4 CLI + 1 SDK + 25 endpoints => CLI=%d SDK=%d resto=%d" % (cli, sdk, len(PH) - cli - sdk))
    mn, mx, plano = efforts()
    print("esforco por fase (Plano §2.1):", {k: (mn[k], mx[k]) for k in mn})
    print("soma min/max das %d fases: %d / %d (Plano declara 271–363)" % (len(mn), sum(mn.values()), sum(mx.values())))
    g, linha = plano_graph(plano)
    print("grafo de fases do Plano (§2.2):", linha)
    c0, p0 = longest(g, mn); c1, p1 = longest(g, mx)
    print("caminho critico recalculado (minimos): %d  %s" % (c0, "→".join(p0)))
    print("caminho critico recalculado (maximos): %d  %s" % (c1, "→".join(p1)))
    gd = derived_graph_com_release()
    d0, q0 = longest(gd, mn); d1, q1 = longest(gd, mx)
    print("\ngrafo de fases DERIVADO das arestas 'impl' entre modulos (+ F12 agregando F8..F11, como no Plano):")
    for k in sorted(gd, key=lambda s: int(s[1:])):
        print("  %-3s <- %-18s | Plano declara <- %s" % (k, ",".join(gd[k]) or "-", ",".join(g[k]) or "-"))
    print("caminho critico no grafo derivado (minimos): %d  %s" % (d0, "→".join(q0)))
    print("caminho critico no grafo derivado (maximos): %d  %s" % (d1, "→".join(q1)))
    faltam = {k: sorted(set(gd[k]) - set(g[k]), key=lambda s: int(s[1:])) for k in gd if set(gd[k]) - set(g[k])}
    def anc(gr, n, seen=None):
        seen = seen if seen is not None else set()
        for x in gr.get(n, []):
            if x not in seen:
                seen.add(x)
                anc(gr, x, seen)
        return seen
    nao_impl = {k: [d for d in gd[k] if d not in anc(g, k)] for k in gd}
    nao_impl = {k: v for k, v in nao_impl.items() if v}
    print("pre-requisitos exigidos pelos modulos que o grafo de fases do Plano NAO implica (nem transitivamente):", nao_impl)
    sobra = {k: sorted(set(g[k]) - set(gd[k]), key=lambda s: int(s[1:])) for k in g if set(g[k]) - set(gd[k])}
    print("pre-requisitos declarados no Plano sem aresta 'impl' de modulo que os sustente:", sobra)
    # (d) extra: fase por modulo vs ARQUITETURA §5
    arq = txt("ARGON_PROJECT_ARCHITECTURE.md")
    tab = arq.split("| Fase | Módulos que entram |")[1].split("\n\n")[0]
    mapa = {}
    for lin in tab.splitlines():
        mm = re.match(r"\| (F\d+) \| (.+) \|", lin)
        if mm:
            for tok in re.split(r",\s*", re.sub(r"\(.*?\)", "", mm.group(2))):
                tok = tok.strip()
                rg = re.fullmatch(r"M(\d+)–M(\d+)", tok)
                if rg:
                    for i in range(int(rg.group(1)), int(rg.group(2)) + 1):
                        mapa["M%02d" % i] = mm.group(1)
                elif re.fullmatch(r"M\d+", tok):
                    mapa[tok] = mm.group(1)
    dif = [(k, MOD[k]["Fase"], mapa.get(k, "—")) for k in sorted(MOD) if MOD[k]["Fase"] != mapa.get(k, "—")]
    print("\nARQUITETURA §5 (tabela fase->modulos) x coluna Fase da matriz de modulos: %d modulos citados na §5; divergencias: %d" % (len(mapa), len(dif)))
    for k, f_csv, f_arq in dif:
        print("  %s %-20s CSV=%-4s ARQUITETURA §5=%s" % (k, MOD[k]["Módulo"], f_csv, f_arq))

    # ---------------- (e)
    h("(e) 'phase' vazia no REQUIREMENTS_STATUS.json x fase na matriz de rastreabilidade")
    vazios = [i for i in STATUS["items"] if not i["phase"]]
    print("itens com phase vazia: %d de %d | por kind: %s" % (len(vazios), len(STATUS["items"]), dict(collections.Counter(i["kind"] for i in vazios))))
    trf = {r["Req ID"]: r["Fase"] for r in TR}
    print("desses, com Fase preenchida na matriz de rastreabilidade: %d de %d" % (sum(1 for i in vazios if trf.get(i["id"])), len(vazios)))
    print("distribuicao da Fase (matriz) para os itens vazios:", dict(sorted(collections.Counter(trf[i["id"]] for i in vazios).items())))
    sup_dif = [(i["id"], i["phase"], trf[i["id"]]) for i in STATUS["items"] if i["phase"] and i["phase"] != trf[i["id"]]]
    print("itens com phase preenchida que divergem da matriz:", sup_dif or "nenhum")
    print("mesmo conjunto de IDs (JSON x matriz):", {i["id"] for i in STATUS["items"]} == set(ids))
    ini = (PAINEL / "inicializar-estado.py").read_text(encoding="utf-8")
    for n, lin in enumerate(ini.splitlines(), 1):
        if '"phase": ""' in lin or 'ler_csv("ARGON_NEXUS_MATRIZ_PARIDADE.csv")' in lin or '"phase": r["Fase"]' in lin:
            print("  painel/inicializar-estado.py:%d: %s" % (n, lin.strip()))
    print("estado de todos os itens:", dict(collections.Counter(i["status"] for i in STATUS["items"])))
    test_desc = sum(1 for i in STATUS["items"] if i["kind"] == "parity" and not i["test"].startswith("T-"))
    print("itens de paridade cujo 'test' e descricao (nao ID T-F-*):", test_desc, "| itens S* cujo 'test' e so ID:", sum(1 for i in STATUS["items"] if i["kind"] == "superiority" and i["test"].startswith("T-S")))
    print("existe a pasta de evidencia citada na matriz (auditoria/evidencias):", (AUD / "evidencias").exists(),
          "| existe docs/goal/evidence:", (GOAL / "evidence").exists())


# ----------------------------------------------------------------------------------------
def tabelas():
    r2m = req_to_module()
    dep = collections.defaultdict(list)
    for a, b, t in EDGES:
        dep[a].append(b + ("*" if t == "contrato" else ""))
    extra = {"M35": "G + lib GPL linkada", "M19": "G + credencial do host", "M20": "G + credencial do host"}
    glob = collections.Counter(m["Dependências proibidas"] for m in MODS).most_common(1)[0][0]
    print("##GLOBAL", glob)
    print("##MODULOS")
    for m in MODS:
        prib = extra.get(m["ID"], "G") if m["Dependências proibidas"] == glob else m["Dependências proibidas"]
        print("| %s | %s | %s | %s | `%s` | `%s` | %s | %s | %s |" % (m["ID"], m["Módulo"], m["Camada"], m["Fase"], m["Diretório"],
              m["Interfaces públicas"].replace("|", "/"), ", ".join(dict.fromkeys(dep[m["ID"]])) or "—", prib, m["Requisitos (n)"]))
    print("##PORFASE")
    por = collections.defaultdict(list)
    for m in MODS:
        por[m["Fase"]].append(m["ID"])
    for f in sorted(por, key=lambda s: (rk(s) if rk(s) is not None else 99)):
        print("| %s | %d | %s |" % (f, len(por[f]), ", ".join(por[f])))
    print("##FASEREQ")
    fases = ["F%d" % i for i in range(13)]
    cp = collections.Counter(); cs = collections.Counter(); multi = collections.defaultdict(list)
    for r in TR:
        f = "F%d" % req_phase_min(r["Fase"])
        (cp if r["Tipo"] == "PARITY_REQUIRED" else cs)[f] += 1
        if "/" in r["Fase"]:
            multi[f].append(r["Req ID"])
    for f in fases:
        print("%s|%d|%d|%s" % (f, cp[f], cs[f], ",".join(multi[f])))
    print("TOTAL|%d|%d" % (sum(cp.values()), sum(cs.values())))
    print("##REQ")
    tst = {i["id"]: i["test"] for i in STATUS["items"]}
    for r in TR:
        rid = r["Req ID"]; mid = r2m[rid][0]
        print("%s|%s|%s|%s|%s|%s|%s" % (rid, r["Requisito"], r["Fase"], mid, tst[rid], MOD[mid]["Testes obrigatórios"], r["Artefato de evidência"]))


if __name__ == "__main__":
    {"verif": verif, "tabelas": tabelas}[sys.argv[1]]()
```

</details>
