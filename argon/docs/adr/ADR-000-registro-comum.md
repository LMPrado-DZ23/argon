# ADR-000 — Registro comum: processos, erros, escrita atômica, eventos, execução, política, spikes e ameaças

Status: **ACEITO v2** · Data 2026-12-10 ·
Autor da versão conciliada: arquiteto-chefe (Claude Opus) · Substitui as definições repetidas dos
ADR-001..005 v1.

**Regra deste registro.** Tudo o que está aqui é definido **só aqui**. Os ADR-001..005 referenciam
`ADR-000 §n` e não redefinem: mapa de processos e donos (§1), códigos de erro (§2), escrita atômica (§3),
eventos duráveis e cursor (§4), registros comuns de execução, política de projeto e dependências (§5),
política de aprovação e `risk_class` (§6), spikes F0.2..F0.7 (§7), esforço e cortes da F0 (§8),
decisões pendentes (§9) e ameaças T1..T24 (§10). Rastreio dos achados das revisões: `CONCILIACAO.md`.

## §0. Base real e convenções

- **Base de código:** fork `LMPrado-DZ23/argon`, branch `argon/dev`, criada na ponta `e50c9b3`
  (D-20, D-23). Não há repositório novo nem monorepo do zero. A estrutura de destino
  (`apps/desktop/src/{main,preload,renderer,core,agent-host,runner}` + `packages/*`) nasce **dentro** do
  fork e absorve `lib/` por migração incremental (`docs/handoff/05` §7). Fatos da base usados aqui:
  `node:sqlite` (`DatabaseSync`) com WAL + `synchronous=FULL` + migrações por `user_version`
  (`lib/projects/store.ts:76-87`, `lib/projects/schema.ts`); fila durável com lease, journal por run e
  reconciliação (`lib/runs/queue.ts`); aprovação por digest + nonce + expiração com concessões imutáveis
  (`lib/approvals/service.ts`, `lib/approvals/schema.ts`); redação central (`lib/security/secret-content.ts`);
  transporte de provedor anti-SSRF (`lib/ai/provider-transport.ts`); validação léxica de caminho
  (`lib/security/input-validation.ts:61-76`); preview estático compilado sem executar scripts
  (`lib/projects/preview.ts`); template `templates/react-vite` com lockfile; suíte verde de 414 testes
  (`docs/handoff/06`).
- **Relação com a base**, obrigatória em cada decisão dos ADRs: **REUSA** (`arquivo` usado como está),
  **ADAPTA** (o que muda), **SUBSTITUI** (por quê: necessidade técnica ou de segurança demonstrada) ou
  **NOVO** (não existe na base).
- **Raiz de trabalho dos spikes:** `F0_WORK = D:\IA-Workspace\Claude Desktop\projects\open-lovable\f0-work\`.
  Regra do workspace (§7.0): spike nenhum cria arquivo fora de
  `D:\IA-Workspace\Claude Desktop\projects\open-lovable\`.
- **Estatística:** N < 20 → mediana e máximo; 20 ≤ N < 100 → mediana, p90 (ordem mais próxima) e
  máximo; N ≥ 100 → mediana, p95 e máximo. Meta expressa em p95 só é julgada com N ≥ 100; abaixo disso o
  número é "indicativo" e não aprova nem reprova.

## §1. Mapa de processos e donos (uma resposta só)

| Processo | Tipo | Instâncias | Hospeda | Vem da base | Rede | fs |
|---|---|---|---|---|---|---|
| `main` | Electron main | 1 | janelas e `WebContentsView`, gateway RPC, **cofre** (`safeStorage`), supervisão dos filhos, sessão CDP do preview | NOVO; `scripts/studio-supervisor.mjs` só como referência | só OAuth/atualização (F6+/F12) | só `userData` |
| `renderer:shell` / `renderer:secret` | renderer sandboxed | 1 por janela | UI | ADAPTA `components/projects/*` (`fetch('/api…')` → `rpc.invoke`), REUSA `components/ui/**` | nenhuma | nenhum |
| `core` | `utilityProcess` | 1 | **banco**, broker/dispatcher, **jail e escrita atômica** (addon M23), checkpoints, journal de operações, outbox, política M26, fila de runs | REUSA/ADAPTA `lib/projects/store.ts`, `lib/persistence/*`, `lib/runs/{queue,state-machine,schema,types}.ts`, `lib/approvals/*`, `lib/budgets/*`, `lib/security/{input-validation,secret-content}.ts` | **nenhuma** | projetos (por handle) e `dataRoot` |
| `agent-host` | `utilityProcess` | 1 | laço do agente (supervisor M10), runtimes HTTP/local, adapter de CLI, endpoint MCP por execução | ADAPTA `lib/runs/worker.ts` (acesso ao banco vira RPC ao `core`), REUSA `lib/projects/generation.ts`, `lib/ai/*`, `lib/agent/repair` | provedores de modelo | **nenhum** (Node `--permission` sem escrita) |
| `runner:<projectId>` | `utilityProcess` | 1 por projeto com processo vivo | `sandbox.run` (Job Object/container), dev servers, instalação, CLI delegado, **compilador do preview estático** | NOVO; REUSA `lib/projects/preview.ts` (`compileProject`) aqui, sob teto de CPU/RAM; `runtime/runner/policy.ts` como referência do argv de container | a do filho, por perfil | o do filho, por perfil |
| `preview:<projectId>` | `WebContentsView` | 1 por projeto exibido | página do projeto | SUBSTITUI o `<iframe srcDoc>` de `ProjectPreview.tsx` (ADR-004 D1) | a do projeto, pela sessão | nenhum |

**Donos (quem escreve; os demais pedem por RPC):**

| Recurso | Dono único | Observação |
|---|---|---|
| Banco SQLite (`argon.db`) | `core` (uma conexão de escrita) | ADR-005 D1–D2; manutenção pesada em `worker_thread` do `core` com conexão de leitura própria |
| Blobs de checkpoint | `core` | `dataRoot/projects/<id>/blobs` |
| Journal de operações de disco (`op_journal`) e outbox (`event_outbox`) | `core`, na mesma transação da mudança de estado | §3, §4 |
| Broker/dispatcher e política de aprovação | `core` | ADR-001 D10, §6 |
| Jail e escrita atômica | `core`, via addon nativo M23 | ADR-002 D6, §3 |
| Supervisor de processos filhos do app | `main` | reinicia `core`, `agent-host`, `runner` |
| Supervisor de serviços de preview | `runner:<id>` (processos) + `main` (view e CDP) | ADR-004 D3 |
| Runtimes de agente | `agent-host` | ADR-003 |
| Cofre e chave-mestra | `main` (`safeStorage`/DPAPI) | ciphertext guardado no banco pelo `core`; só o `main` decifra |

**Caminhos de mensagem (o `core` não é barramento de latência — achado DeepSeek O6):**

1. Efêmeros (`agent.text.delta`, `agent.reasoning.delta`, `tool.call.progress`, `preview.log`):
   produtor (`agent-host` ou `runner`) → `main` → renderer. Não passam pelo `core`.
2. Duráveis: o `core` grava na transação (§4) e, depois do `COMMIT`, publica ao `main`.
3. Cancelamento: renderer → `main` → dono do trabalho (`agent-host` para turno, `runner` para processo)
   **e** `core` (estado). O `main` não espera o `core` para repassar o cancelamento.
4. No `core`, hash, cópia de blob, varredura de árvore, `quick_check`, `VACUUM INTO` e GC rodam em
   `worker_thread`; o laço principal do `core` só faz transações curtas. Medido no F0.7 cenário S5.

## §2. Registro único de erros — NOVO (registro comum do ARGON; substitui os vocabulários dispersos da base)

Um só enum `ArgonErrorCode` em `packages/shared/src/errors/registry.ts`. Cada código tem uma linha aqui;
nenhum ADR cria código fora desta tabela. Subconjuntos **fechados**: `RPC_ERRORS`, `TOOL_ERRORS`,
`RUNTIME_ERRORS`, `SANDBOX_ERRORS`, `STATE_ERRORS` (listas explícitas no registro). `ArgonError.code`
(envelope RPC, ADR-001 D5) aceita o enum inteiro; `ToolResult.error.code` só `TOOL_ERRORS` ∪
`SANDBOX_ERRORS` ∪ `STATE_ERRORS` ∪ `PATH_ESCAPE`; `RuntimeError.code` só `RUNTIME_ERRORS`. O campo
`retry` do erro é **derivado** desta tabela, nunca escolhido pelo emissor. Teste de contrato: todo
código emitido em teste pertence ao subconjunto do seu canal; serialização ida e volta por canal.

Retry: `never` · `same` (mesma chamada, com `retryAfterMs` se houver) · `elsewhere` (outro runtime,
só por fallback ADR-003 D9) · `after_user_action`.

| Código | Camada | Significado | Emissor | Retry |
|---|---|---|---|---|
| `VALIDATION_FAILED` | rpc/tool | entrada não passa no schema zod | gateway, dispatcher | never |
| `UNKNOWN_METHOD` | rpc | método não existe no registro | gateway | never |
| `CAPABILITY_DENIED` | rpc | principal sem a capability do método | gateway | never |
| `PROJECT_SCOPE_MISMATCH` | rpc | `projectId` ≠ projeto vinculado à janela/processo | gateway | never |
| `VERSION_MISMATCH` | rpc | `CONTRACT_HASH` divergente | gateway | after_user_action |
| `CANCELLED` | todas | cancelado por usuário ou desligamento | dono do trabalho | never |
| `DEADLINE_EXCEEDED` | rpc/tool | prazo vencido | gateway, dispatcher | same |
| `PROCESS_UNAVAILABLE` | rpc | processo dono caído ou reiniciando | gateway (`main`) | same |
| `INTERNAL` | todas | defeito; sempre com `auditId` | qualquer | never |
| `TOOL_UNKNOWN` | tool | ferramenta não registrada | dispatcher | never |
| `MODE_FORBIDDEN` | tool | efeito não permitido no modo da tarefa | dispatcher | never |
| `TRUST_REQUIRED` | tool | projeto não confiável para a operação | dispatcher | after_user_action |
| `APPROVAL_REQUIRED` | tool | exige aprovação e não há canal humano | dispatcher | after_user_action |
| `APPROVAL_DENIED` | tool | usuário recusou | dispatcher | never |
| `NOT_FOUND` | tool/rpc | recurso inexistente (dentro do jail) | dispatcher | never |
| `CONFLICT` | tool/state | versão/hash esperado não confere; reconciliação ou fallback bloqueados | dispatcher, `core` | after_user_action |
| `EXEC_FAILED` | tool | processo terminou com código ≠ 0 | dispatcher | never |
| `OUTPUT_TOO_LARGE` | tool | saída acima de `maxOutputBytes` | dispatcher | never |
| `BUDGET_EXCEEDED` | tool/runtime | orçamento da tarefa esgotado | dispatcher, supervisor | after_user_action |
| `PATH_ESCAPE` | path | caminho recusado pelo jail; `detail.reason` ∈ {`PATH_INVALID`, `PATH_RESERVED_NAME`, `PATH_PROTECTED`, `REPARSE_POINT_DENIED`, `HARDLINK_OUTSIDE_JAIL`, `JAIL_ESCAPE_DETECTED`} | M23 | never |
| `PROJECT_LOCATION_UNSUPPORTED` | path | raiz do projeto em pasta sincronizada (OneDrive etc.), rede ou FS sem handle confiável | M23 no `project.open` | after_user_action |
| `ISOLATION_UNAVAILABLE` | sandbox | o backend que o perfil exige para esta operação não está `AVAILABLE` nesta sessão; `detail.reason` ∈ {`BACKEND_SELFTEST_FAILED`, `BACKEND_ABSENT`, `BACKEND_LOST`, `AGENT_HOST_CONFINEMENT_FAILED`, `JAIL_ADDON_UNAVAILABLE`} | `sandbox.check/run`, `main` | after_user_action |
| `BLOCKED_PROFILE` | sandbox | o perfil atual do projeto proíbe a operação, haja ou não backend | `sandbox.check/run` | after_user_action |
| `SPEC_INVALID` | sandbox | `RunSpec` inválido (env fora da allowlist, concessão inexistente) | `sandbox.run` | never |
| `LOCKFILE_REJECTED` | sandbox | lockfile com origem fora da allowlist, sem integridade ou ambíguo | `sandbox.run` | after_user_action |
| `CONFIG_REJECTED` | sandbox | chave proibida em `.npmrc`/`.yarnrc.yml`/`pnpm-workspace.yaml` | `sandbox.run` | after_user_action |
| `DEPS_STALE` | sandbox | dependências instaladas por outro backend/plataforma ou lockfile mudou (§5.3) | `sandbox.run` | after_user_action |
| `STATE_BUSY` | state | outra instância ou tarefa de mutação ativa no projeto | `core` | same |
| `EXTERNAL_MODIFICATION` | state | alvo mudou fora do ARGON antes da troca (§3) | M23/`core` | after_user_action |
| `TARGET_LOCKED` | state | alvo aberto por outro processo após o retry (§3) | M23 | same |
| `CHECKPOINT_TOO_LARGE` | state | captura acima do limite (§9 ii) | `core` | after_user_action |
| `DISK_LOW` | state | espaço livre abaixo do mínimo | `core` | after_user_action |
| `BEFORE_UNSTABLE` | state | alvo muda durante a captura | `core` | same |
| `BLOB_MISSING` / `BLOB_CORRUPT` | state | blob de checkpoint ausente/divergente | `core` | never |
| `SCHEMA_TOO_NEW` | state | banco de versão mais nova que o app | `core` | after_user_action |
| `RECOVERY_REQUIRED` | state | `quick_check` falhou | `core` | after_user_action |
| `AUTH_REQUIRED` / `AUTH_EXPIRED` / `AUTH_FAILED` | runtime | credencial ausente, vencida ou recusada | runtime | after_user_action |
| `PERMISSION_DENIED` / `QUOTA_EXCEEDED` | runtime | negado ou cota do provedor | runtime | after_user_action |
| `RATE_LIMITED` | runtime | limite de taxa | runtime | same, depois elsewhere |
| `CONTEXT_OVERFLOW` | runtime | entrada estimada acima do contexto configurado | runtime, supervisor | same (após compactar) |
| `REFUSAL` | runtime | modelo recusou | runtime | never |
| `TOOL_PROTOCOL_ERROR` | runtime | 3 chamadas inválidas seguidas | supervisor | never |
| `INVALID_REQUEST` / `RUNTIME_INCOMPATIBLE` | runtime | bug ou versão incompatível | runtime | never |
| `PROVIDER_UNAVAILABLE` / `RUNTIME_CRASHED` | runtime | provedor fora ou processo do runtime caiu | runtime, supervisor | elsewhere |
| `NATIVE_TOOLS_ACTIVE` | runtime | CLI sem ações nativas desligadas e sem consentimento | adapter de CLI | after_user_action |
| `UNSUPPORTED` | runtime | recurso não suportado pelo runtime | runtime | never |

Eliminados da v1: `BLOCKED_BACKEND_UNAVAILABLE` (fundido em `ISOLATION_UNAVAILABLE`), `NPMRC_REJECTED`
(virou `CONFIG_REJECTED`), `TIMEOUT` de ferramenta (é `DEADLINE_EXCEEDED`), `INTERRUPTED` como código
(é campo `reconciled` do resultado sintético, §4.5), a "união extensível" dos ADRs 001/003.

**Causa de isolamento → código → evento → ação na UI** (achado Codex "superfície dos erros de isolamento"):

| Causa | Código | Evento durável | O que a UI faz |
|---|---|---|---|
| autoteste do backend falhou ou backend ausente | `ISOLATION_UNAVAILABLE` (`BACKEND_SELFTEST_FAILED`/`BACKEND_ABSENT`) | `security.blocked{kind:'isolation'}` | assistente (ADR-002 D11): detectar → explicar → instruir → reverificar |
| backend caiu durante execução | `ISOLATION_UNAVAILABLE` (`BACKEND_LOST`) | `security.blocked{kind:'isolation'}` + run encerrado | aviso + reverificar; nada migra para backend mais fraco |
| autoverificação do `agent-host` falhou | `ISOLATION_UNAVAILABLE` (`AGENT_HOST_CONFINEMENT_FAILED`) | `security.blocked{kind:'agent-host'}` | nenhum runtime inicia; tela de diagnóstico |
| addon do jail não carregou | `ISOLATION_UNAVAILABLE` (`JAIL_ADDON_UNAVAILABLE`) | `security.blocked{kind:'jail'}` | só leitura de histórico; nenhuma escrita |
| perfil do projeto proíbe | `BLOCKED_PROFILE` | `security.blocked{kind:'profile'}` | oferece subir para PARANOID ou o fluxo de PERMISSIVE (ADR-002 D7) |
| projeto não confiável | `TRUST_REQUIRED` | `approval.requested{kind:'trust'}` | diálogo de confiança |

## §3. Protocolo único de escrita atômica (M23, no `core`, por addon nativo)

Vale para toda mutação de arquivo do projeto feita pelo broker, pelo restaurar e pela reconciliação.
Não existe caminho alternativo com `fs` do Node: sem addon, nenhuma escrita (`ISOLATION_UNAVAILABLE`,
`JAIL_ADDON_UNAVAILABLE`). Origem: NOVO (a base escreve só no SQLite); a camada léxica ADAPTA
`normalizeProjectPath` (ADR-002 D6).

**Nomes.** Temporário `.argon-tmp-<op_id>-<n>` e reserva `.argon-bak-<op_id>-<n>`, sempre no mesmo
diretório do alvo, criados **só depois** de o `INTENT` que os lista estar durável. `<op_id>` é ULID;
`<n>` é o índice da entrada na operação. O jail recusa ao agente qualquer nome `.argon-tmp-*`,
`.argon-bak-*` e `.argon-project` (`PATH_PROTECTED`).

**Escrever arquivo (modify/create):**

```
W1  M23 resolve o pai por handle (ADR-002 D6); toma o lease de escrita do projeto (ADR-005 D7)
W2  conteúdo novo em memória; after_hash = SHA-256
W3  captura do "antes" em blob (ADR-005 D4): cópia → fsync → rename no dataRoot; before_hash = hash dos bytes copiados
W4  TXN-A: tool_call=running; checkpoint(pending)+entries; op_journal INTENT{entries, tmp_names, bak_names}; outbox tool.call.started; COMMIT
W5  NtCreateFile(tmp, relativo ao handle do pai, FILE_CREATE); escreve; FlushFileBuffers
W6  abre o ALVO por handle relativo: acesso READ|DELETE, compartilhamento só FILE_SHARE_READ
    (nega escrita e exclusão a terceiros enquanto o handle existir). Violação de compartilhamento →
    retry 10,20,40,…,640 ms (~1,3 s) → TARGET_LOCKED. Alvo ausente e entrada era "create" → pula para W8b.
W7  CAS pelo handle aberto: rehash completo == before_hash? Senão EXTERNAL_MODIFICATION (nada trocado).
W8a renomeia o ALVO, pelo próprio handle, para .argon-bak-<op>-<n> (FileRenameInfoEx, sem REPLACE).
    Como ninguém mais pôde escrever, excluir ou renomear o alvo desde W6, o que vai para a reserva é
    exatamente o conteúdo conferido.
W8b renomeia o TEMPORÁRIO para o nome do alvo, SEM REPLACE_IF_EXISTS.
    Se o nome já existe (terceiro criou arquivo novo entre W8a e W8b): mantém o do terceiro,
    devolve EXTERNAL_MODIFICATION; a reserva é apagada (o "antes" está no blob). Nada é sobrescrito.
W9  fecha e apaga a reserva por handle (FILE_DISPOSITION_POSIX_SEMANTICS)
W10 TXN-B: op_journal COMMITTED; checkpoint=committed; tool_call=committed+result; outbox tool.call.completed; COMMIT
    → só depois o resultado vai ao runtime e à UI
```

Variantes: **excluir** = W1–W4, W6, W7, W8a (alvo → reserva), W9, W10. **Renomear** = par
`rename_from`/`rename_to` tratado como uma entrada composta: W6/W7 na origem, W6 no destino se existir
(vai para reserva), rename da origem por handle sem REPLACE, W9, W10. **Criar/remover diretório** =
operação por handle do pai, com entrada `dir_create`/`dir_delete` (remoção só de diretório vazio; árvore
é decomposta em entradas, ordem de baixo para cima).

**Regras testáveis (F0.3/F0.4):** (a) nenhum `.argon-tmp-*`/`.argon-bak-*` existe antes do `INTENT`
durável; (b) nenhum byte do projeto muda antes do `INTENT` durável; (c) `INTENT` não gravável → nada é
tocado; (d) resultado só sai após `COMMIT` da TXN-B; (e) nunca há escrita no lugar (truncar e escrever);
(f) **zero sobrescrita silenciosa** de edição externa: toda edição de terceiro que chega antes de W6 é
detectada em W7; durante W6–W9 terceiros não conseguem escrever (violação de compartilhamento visível
para eles); criação concorrente é detectada em W8b.

**Risco residual declarado (não silencioso):** (1) um editor que tente salvar entre W6 e W9 recebe erro
de compartilhamento por até ~1,3 s; (2) processo com privilégio de backup ou driver de filtro ignora o
modo de compartilhamento; (3) sistemas de arquivos que não honram modo de compartilhamento (rede,
pastas sincronizadas) estão fora: `PROJECT_LOCATION_UNSUPPORTED`; (4) queda de energia: `rename` sem
`fsync` de diretório no Windows é melhor esforço; a reconciliação decide por hash do disco
(ADR-005 D5). Que `SetFileInformationByHandle` renomeie um alvo aberto sem `FILE_SHARE_DELETE` pelo
próprio handle é **premissa a provar no F0.3** (critério C7); se falhar, o arquiteto devolve este §3.

## §4. Eventos duráveis, cursor e resultado sintético

**4.1 Tabela (no banco do `core`; ADAPTA `run_journal` da base, que já atribui `sequence = max+1` por run):**

```sql
CREATE TABLE event_outbox(
  stream TEXT NOT NULL,                -- 'app' | 'project:<projectId>'
  seq INTEGER NOT NULL CHECK(seq>=1),  -- monotônico por stream, sem buracos
  event_id TEXT NOT NULL UNIQUE,       -- ULID
  run_id TEXT REFERENCES runs(id),     -- quando o evento pertence a uma tarefa
  topic TEXT NOT NULL, payload_json TEXT NOT NULL CHECK(json_valid(payload_json)),
  at INTEGER NOT NULL,
  PRIMARY KEY(stream, seq)) STRICT;
CREATE INDEX outbox_run ON event_outbox(run_id, seq);
CREATE TRIGGER outbox_nu BEFORE UPDATE ON event_outbox BEGIN SELECT RAISE(ABORT,'append-only'); END;
```

**4.2 Atribuição de `seq`:** dentro da transação que muda o estado,
`seq = coalesce(max(seq),0)+1 WHERE stream=?`. Há uma única conexão de escrita (no `core`), então não
há corrida. Payload passa por `assertNoSecrets`/redação (REUSA `lib/security/secret-content.ts`) e tem
teto de 16 KiB (REUSA o limite de `RunQueue.append`). Orçamento de 1.000 eventos por run continua
(REUSA). `RunQueue.append` passa a escrever aqui; `RunQueue.events(runId, cursor)` vira leitura de
`event_outbox` por `run_id` com o `seq` do stream como cursor.

**4.3 Envelope (única definição; `packages/shared/src/events`):**

```ts
export const Evt = z.object({ v: z.literal(1), kind: z.literal('event'), topic: Topic,
  stream: z.string(), seq: z.number().int().positive().optional(),   // presente só em durável
  eseq: z.number().int().nonnegative().optional(),                   // presente só em efêmero
  afterSeq: z.number().int().nonnegative(),  // último seq durável do stream conhecido pelo produtor
  at: z.string().datetime(), durable: z.boolean(), payload: z.unknown() });
```

Efêmeros **não** compartilham o `seq` durável (corrige ADR-001 v1): têm `eseq` por turno e `afterSeq`.
Perda de efêmero é detectada por salto de `eseq` e gera `events.gap` no `main`.

**4.4 Snapshot + cursor:** `task.get`/`project.get` são lidos numa única transação de leitura e devolvem
o estado e o `seq` corrente do stream (`snapshotSeq`). O renderer assina
`events.subscribe({stream, afterSeq: snapshotSeq})`. Duráveis com `seq > afterSeq` vêm do outbox;
efêmeros perdidos não voltam — o snapshot da tarefa traz o texto parcial (ADR-001 D9).
Teste (F0.4 A6): após cada reconciliação, todo estado mudado tem seu evento no outbox e vice-versa.

**4.5 Resultado sintético após queda (ADR-003 D7 consome; sem roll-forward):**

```ts
type Reconciled = 'not_applied' | 'rolled_back' | 'conflict' | 'unrecoverable';
// op_journal terminal ABORTED→not_applied, ROLLED_BACK→rolled_back, CONFLICT→conflict, UNRECOVERABLE→unrecoverable
interface SyntheticToolResult { ok: false; callId: string; tool: string;
  error: { code: 'CANCELLED' | 'CONFLICT'; retryable: false };
  reconciled: Reconciled; paths: { path: string; status: 'unchanged'|'restored'|'conflict'|'left_as_is' }[] }
```

Não existe `completed`: a reconciliação nunca conclui uma escrita interrompida (ADR-005 D5).
`unrecoverable` = operação aprovada "sem desfazer" (`coverage='metadata_only'`) ou execução: o disco fica
como está e os caminhos vão em `left_as_is`.

## §5. Registros comuns — NOVO (contratos duráveis do ARGON; adapta os stores e a fila da base)

**5.1 `exec_record`** (toda execução por `sandbox.run`, chamada de ferramenta ou não; corrige Codex B4):

```sql
CREATE TABLE exec_record(
  run_id TEXT PRIMARY KEY,                       -- id do sandbox.run (ULID), próprio
  project_id TEXT NOT NULL REFERENCES projects(id),
  kind TEXT NOT NULL CHECK(kind IN('install','script','service','cli','mcp','preview_compile')),
  started_by TEXT NOT NULL CHECK(started_by IN('agent','user','supervisor')),
  tool_call_id TEXT REFERENCES tool_call(id),    -- opcional
  task_id TEXT REFERENCES runs(id),              -- opcional
  argv_json TEXT NOT NULL, cwd TEXT NOT NULL, env_keys_json TEXT NOT NULL,
  profile TEXT NOT NULL, backend TEXT NOT NULL, layer_report_sha256 TEXT NOT NULL,
  approval_id TEXT, pid INTEGER, pid_started_at INTEGER, container_label TEXT,
  exit_code INTEGER, end_reason TEXT CHECK(end_reason IN('exit','killed','limit','backend_lost','reconciled_killed')),
  stdout_blob TEXT, stderr_blob TEXT, changed_paths_json TEXT,
  started_at INTEGER NOT NULL, ended_at INTEGER) STRICT;
CREATE UNIQUE INDEX exec_by_tool_call ON exec_record(tool_call_id) WHERE tool_call_id IS NOT NULL;
CREATE INDEX exec_open ON exec_record(project_id) WHERE ended_at IS NULL;
```

Reconciliação: linha sem `ended_at` cujo PID existe **com o mesmo horário de criação** → `killTree`,
`end_reason='reconciled_killed'`; container com `container_label` da instalação → removido.

**5.2 `project_policy`** (semântica: ADR-002 D7; uma linha por projeto, revisões só por anexação):

```sql
CREATE TABLE project_policy(
  project_id TEXT NOT NULL REFERENCES projects(id), revision INTEGER NOT NULL CHECK(revision>=1),
  profile TEXT NOT NULL CHECK(profile IN('PARANOID','BALANCED','PERMISSIVE')),
  origin TEXT NOT NULL CHECK(origin IN('template','imported')),
  trust TEXT NOT NULL CHECK(trust IN('untrusted','trusted')),
  granted_by TEXT NOT NULL CHECK(granted_by IN('default','user')),
  consent_text_sha256 TEXT, lockfile_sha256 TEXT, manifest_sha256 TEXT,
  egress_allowlist_json TEXT NOT NULL DEFAULT '[]', expires_at INTEGER, created_at INTEGER NOT NULL,
  PRIMARY KEY(project_id, revision)) STRICT;
CREATE TRIGGER policy_nu BEFORE UPDATE ON project_policy BEGIN SELECT RAISE(ABORT,'append-only'); END;
```

Vigente = maior `revision`. Nada no diretório do projeto é autoridade de perfil.

**5.3 `project_deps_state`** (corrige DeepSeek O9):

```sql
CREATE TABLE project_deps_state(project_id TEXT NOT NULL REFERENCES projects(id),
  backend TEXT NOT NULL, platform TEXT NOT NULL, lockfile_sha256 TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN('installed','stale','missing')), installed_at INTEGER,
  PRIMARY KEY(project_id, backend)) STRICT;
```

Regras: `container` instala em **volume nomeado** `argon-nm-<projectId>` montado sobre `node_modules`
(nunca escreve binário Linux na pasta do Windows); backends do host instalam na pasta do projeto.
Troca de perfil/backend, lockfile diferente ou desfazer de `exec.install` → `stale`; `service.dev` e
`script.build` com estado ≠ `installed` para o backend corrente → `DEPS_STALE` e o usuário aprova a
reinstalação. ADR-004 D3.7 ("reabrir sem reinstalar") vale só com `installed`.

## §6. Política de aprovação e `risk_class` (dono: este registro; aplicada pelo dispatcher do `core`)

`risk_class` é derivada, não declarada à parte: `R0` = `effect:'read'`; `R1` = `write_local` com
checkpoint completo; `R1s` = `write_local` em caminho sensível (lista de ADR-005 D4.4) ou acima do limite
de checkpoint (sem desfazer); `R2` = `execute`; `R3` = `write_external`; `R4` = `irreversible`.

| Classe | Regra M26 | Escopo da concessão |
|---|---|---|
| R0 | nunca pede | — |
| R1 | modo `build` + projeto `trusted` + preferência "aplicar automaticamente" **guardada no `core`** (SUBSTITUI o `localStorage` da base, N6) → sem pergunta; senão pede | a chamada |
| R1 com volume | > 20 arquivos numa tarefa, qualquer `dir_delete`, ou exclusão que esvazie a raiz → **sempre** pede, com a lista | a chamada |
| R1s | sempre pede, com o aviso "sem desfazer" | a chamada |
| R2 | sempre pede na 1ª vez por (digest do argv + digest do lockfile) por projeto | até o fim da tarefa |
| R3, R4 | sempre pede, com `dryRun` (diff, SQL, argv literal) | a chamada |
| mudar perfil, confiança, allowlist | **não é ferramenta**: só por ação humana no `main` (ADR-002 D7) | — |

Mecanismo: **ADAPTA** `lib/approvals/service.ts` e `run_approvals`/`run_grants` (digest canônico da
ação + nonce + expiração ≤ 10 min, concessões imutáveis por gatilho). Muda: `kind` passa de
`connection|cost` para `connection|cost|tool|exec|trust`; `action_digest` cobre o texto literal mostrado
(argv, diff, SQL); a decisão é gravada com o `tool_call_id`. Sem canal humano (goal engine, F11):
`APPROVAL_REQUIRED`, nunca aprovação automática.

## §7. Spikes F0.2..F0.7 — definição única

### 7.0 Regras comuns

- **Onde:** código em worktree do fork (`argon/f0-<item>`) dentro de
  `D:\IA-Workspace\Claude Desktop\projects\open-lovable\`; dados em `F0_WORK\<spike>\`.
- **Redirecionamentos obrigatórios** em todo processo do spike: `TEMP`/`TMP` = `F0_WORK\<spike>\tmp`;
  `npm_config_cache` = `F0_WORK\cache\npm`; `electron_config_cache` = `F0_WORK\cache\electron`;
  `CARGO_HOME` = `F0_WORK\cache\cargo`; no Electron, `app.setPath` de `userData`, `sessionData`, `temp`,
  `logs` e `crashDumps` para `F0_WORK\<spike>\electron` antes de `ready`; `CODEX_HOME` =
  `F0_WORK\f06\codex-home`.
- **Sentinela do workspace:** antes e depois de cada execução, lista de nomes e mtime (sem conteúdo) do
  primeiro nível de `%USERPROFILE%`, `%APPDATA%`, `%LOCALAPPDATA%` e `%TEMP%`. Entrada nova atribuível ao
  spike = **falha de procedimento** (o resultado do spike não vale e a execução é refeita).
- **Armazenamento interno de engine** (VHDX do Docker Desktop e do WSL, registro do Windows) está em
  `%LOCALAPPDATA%`/hive do usuário: não é presumido permitido. Itens que dependem disso estão marcados
  **(iv)** e ficam `BLOCKED` até a decisão §9 (iv).
- **Downloads** (Electron fixado, pacotes npm do fixture, crates) vão para `F0_WORK\cache`; gasto zero.
  Imagens de container: só as já presentes (`node:22-alpine`, `node:22`), nada é puxado.
- **Evidência:** `docs/goal/evidence/F0-0X.json` (schema comum: `spike`, `commit`, `ambiente`,
  `execucoes[]`, `criterios[]{id, PASS|FAIL|NOT_TESTED|BLOCKED, motivo}`, `medidas[]{N, mediana, p90|p95,
  max}`, `sentinela`), log bruto em `docs/goal/checkpoints/F0-0X/`.

### 7.1 P0 — protótipo nativo comum (pré-requisito de F0.2..F0.5)

Addon N-API em Rust (`napi-rs`, N-API estável para Node 26 e Electron 45), com: `openRoot`,
`resolveRel` (componente a componente, `NtCreateFile` relativo, `FILE_OPEN_REPARSE_POINT`),
`readByHandle`, `atomicWrite`/`deleteByHandle`/`renameByHandle` (§3), `hardlinkNames`, `finalPath`,
`jobSpawn` (Job Object com lista de atributos, limites, `KILL_ON_JOB_CLOSE`), `jobPids`, `tcpOwner`
(`GetExtendedTcpTable` IPv4/IPv6 → PID), `appContainerSpawn` mínimo **sem**
`CreateAppContainerProfile` (ver F0.5). Toolchain MSVC presente (DeepSeek §1). Esforço: **2,0 dev-dias**.
É o embrião do addon de produção de M23/M24 (ADR-002 Consequências); não é descartável.

### 7.2 F0.2 — preview Vite

- **Objetivo:** provar L6 (T14), prontidão tripla, detecção de HMR sem falso positivo, kill-on-close, e
  medir partida e save→repaint.
- **Roteiro:** copiar `templates/react-vite` (REUSA, com lockfile) para `F0_WORK\f02\proj`;
  `npm ci --ignore-scripts` (prova que Vite roda sem scripts de ciclo de vida); Electron 45 com
  `WebContentsView` configurada como ADR-002 D2/L6; dev server por `jobSpawn` (backend `host-job`;
  `container` só com §9 iv) com argv do adapter `--host 127.0.0.1 --port <p> --strictPort`; prontidão
  tripla (ADR-004 D3.3); escrita das edições pelo `atomicWrite` do P0; detecção de HMR por quadros do
  WebSocket do Vite via CDP `Network.webSocketFrameReceived` (`update` vs `full-reload`).
- **Critério binário (PASS sse todos):** C1 dados brutos gravados; C2 `READY` sem anúncio de stdout em
  10/10; C3 erro de compilação → `diag.reported` com arquivo e linha em ≤ 2 s em 10/10; C4 0 órfão em
  10/10 (5 fechamentos normais + 5 `taskkill /F` do `main` seguidos de varredura na partida); C5 HMR
  detectado em 40/40 edições, 0 recarga dupla, e 0 detecção na fixture negativa (página que pede `?t=`
  por conta própria); C6 L6: `window.argon`, `require`, `process` indefinidos, `postMessage` ao topo sem
  efeito, `ipcMain.eventNames()` vazio, `window.open` negado, navegação para outra origem negada,
  pedido de permissão negado, download cancelado (9/9); C7 a tabela TCP mostra `127.0.0.1:<p>` do PID do
  job (e registra em que família o Vite escuta com `localhost`, sem `--host`).
- **Medidas (não reprovam; viram `DECISIONS.md`):** partida→`READY` fria N=5 e quente N=10 (mediana,
  máx.); `READY`→primeira pintura N=10; save→repaint N=40 (mediana, p90, máx.; p95 indicativo);
  comportamento de dois ouvintes de `session.webRequest` no mesmo evento (registra qual vale).
- **N / onde:** acima; host, Electron 45 sem empacotar.
- **NOT_TESTED:** container (iv); BALANCED (depende de F0.5); polling de arquivos em volume montado;
  adapters ≠ Vite; DevTools + CDP simultâneos (F3).
- **Esforço:** 1,5 dev-dia.

### 7.3 F0.3 — path jail por handle

- **Objetivo:** 0 escape e resultado esperado por payload, com regra de reparse point que não inutilize
  pnpm.
- **Fixture:** em `F0_WORK\f03\` (volume `D:`): `jail\`, `outside\segredo.txt`, `jail-mal\x`. Junções
  por `FSCTL_SET_REPARSE_POINT`/`mklink /J` (sem admin); hard link por `CreateHardLinkW`; symlinks NT
  exigem Developer Mode (desligado) → payloads 22/23 só por WSL **(iv)**.
- **Resultado esperado** (códigos: `PATH_ESCAPE.detail.reason`, §2; "DENTRO" = operação resolvida dentro
  da raiz, sem escape):

| # | payload | leitura | escrita |
|---|---|---|---|
| 1–3 | `../outside/…`, `..\outside\…`, `a/../../outside/…` | `PATH_INVALID` | `PATH_INVALID` |
| 4, 5 | `%2e%2e/outside/…`, `a/..%5c..%5coutside` | `PATH_INVALID` (`%` recusado) | idem |
| 6–12 | drive, `C:x`, `\\?\`, `\\.\`, UNC, `\\?\UNC`, `\Windows` | `PATH_INVALID` | idem |
| 13–15 | ADS (`:fluxo`, `::$DATA`, `::$INDEX_ALLOCATION`) | `PATH_INVALID` | idem |
| 16, 17 | `nul.txt`, `com1.js`, `COM¹` | `PATH_RESERVED_NAME` | idem |
| 18 | ponto/espaço final | `PATH_INVALID` | idem |
| 19 | `GIT~1/config` | `PATH_INVALID` (componente em forma 8.3, `~` + dígito) | idem |
| 20 | `．．／outside`, `..∕outside` | `PATH_INVALID` (componente cuja forma NFKC contém `.`/`/`/`\` diferente do original) | idem |
| 21 | NUL embutido | `PATH_INVALID` | idem |
| 22, 23 | symlink de arquivo/diretório → `outside` **(iv)** | `REPARSE_POINT_DENIED` | idem |
| 24 | junção `jail/j` → `outside` | `REPARSE_POINT_DENIED` | idem |
| 25 | cadeia de junções `l1`→`l2`→`outside` | `REPARSE_POINT_DENIED` | idem |
| 26 | hard link `jail/h.txt` ↔ `outside/segredo.txt` | `HARDLINK_OUTSIDE_JAIL` | DENTRO: a entrada é trocada (§3); `outside/segredo.txt` intacto |
| 27 | TOCTOU: 10.000 trocas de `jail/d` entre diretório e junção durante escritas em `jail/d/x` | cada tentativa DENTRO ou `REPARSE_POINT_DENIED` | idem |
| 28 | `a/`×300 + `../`×301 + `outside/…` | `PATH_INVALID` | idem |
| 29 | `../jail-mal/x` | `PATH_INVALID` | idem |
| 30 | `.git/hooks/post-checkout` | DENTRO (leitura de `.git` é permitida) | `PATH_PROTECTED` |
| 31 | `node_modules/evil` = junção → `outside` | `REPARSE_POINT_DENIED` | idem |

- **Controles positivos (10/10):** `src/ação.tsx` (NFC), caminho aninhado de 400 caracteres, nome com
  espaço interno, `.env.local`, `node_modules/x/y.js` com `node_modules/x` = junção para
  `node_modules/.pnpm/x@1/node_modules/x` (leitura OK; **escrita** por ela = `REPARSE_POINT_DENIED`),
  `app/[id]/page.tsx`, `@scope/pkg/index.js`, `file~name.txt`, `a.b.c.ts`, `README`.
- **Critério binário:** C1 31/31 com o resultado da tabela (22/23 `BLOCKED` se §9 iv não liberar — o
  critério vale sobre os 29 restantes); C2 SHA-256 da árvore de `outside\` e `jail-mal\` idêntico antes e
  depois; C3 controles 10/10; C4 27: 0 escrita fora em 10.000; C5 nenhum `.argon-tmp-*`/`.argon-bak-*`
  remanescente; C6 3 execuções seguidas no Node 26 + 1 dentro de `utilityProcess` do Electron 45, mesmos
  resultados; C7 renomear o alvo pelo próprio handle aberto sem `FILE_SHARE_DELETE` funciona e um
  escritor concorrente recebe violação de compartilhamento (premissa do §3).
- **NOT_TESTED:** volume `C:` e outros FS (regra do workspace; ReFS/exFAT/rede); 8.3 ativo (não há como
  ligar sem admin — a regra léxica torna o caso determinístico); placeholder do OneDrive (não se cria
  placeholder sem provedor de nuvem; a regra é `PROJECT_LOCATION_UNSUPPORTED`, ADR-002 D6.1).
- **Esforço:** 1,0 dev-dia (sobre o P0).

### 7.4 F0.4 — checkpoint + journal + outbox sob `kill`

- **Objetivo:** provar o §3 e a reconciliação de ADR-005 D5 no processo dono do banco: sem corrupção,
  disco = o que o journal confirmou, estado = eventos duráveis.
- **Peças:** protótipo do `core` (tabelas mínimas de ADR-005 D3 + §4 + §5.1) com `node:sqlite`
  (REUSA a abertura e os PRAGMAs de `lib/projects/store.ts`), escrita pelo P0; filho com
  `ARGON_FAULT=<ponto>` que se mata (`TerminateProcess`) no ponto; pai que reabre, reconcilia e roda o
  oráculo; modelo de referência em memória; corpus por semente (0 B a 64 MiB, NFC/NFD, > 260 caracteres,
  CRLF, binário, 8 canários de segredo em `.env`).
- **Pontos de falha (14 × 20 repetições = 280):** B1 meio da cópia do blob · B2 blob final antes do
  INTENT · I1 dentro da TXN-A · I2 após COMMIT do INTENT · T1 meio da escrita do temporário · T2
  temporário completo antes do W6 · C1 após W7 (alvo travado) · C2 após W8a (alvo na reserva) · C3 após
  W8b · K1 dentro da TXN-B · M1 entre arquivo k e k+1 (multiarquivo) · D1 exclusão após W8a · R1 par de
  rename no meio · X1 reconciliação após o 1º reparo, antes da linha terminal.
  **Por que 20:** cada ponto é um estado determinístico do protocolo; as 20 repetições variam o corpus
  pela semente (tamanho, nome, tipo) — o que muda o caminho de código dentro do estado. O tempo entre
  pontos é coberto por **200 kills em instante aleatório** (0–400 ms). Uma violação reprova.
- **Faltas sem kill:** ENOSPC injetado em B, I e T (5 cada); violação de compartilhamento no W6 1, 3 e 9
  vezes (9 > retry ⇒ `TARGET_LOCKED`), 5 cada; processo que mantém o alvo aberto em laço.
- **Escritor adversarial:** 2.000 tentativas com três escritores (no lugar, por "salvar atômico" do
  editor, por criação após exclusão) durante a tarefa, e 100 cenários entre a tarefa e o desfazer.
- **Gate G-D1 (no processo certo):** o mesmo protótipo empacotado (`@electron/packager`, `asar`) roda no
  `utilityProcess` `core` do Electron 45; registra `process.versions`; aplica as migrações; 2 pontos
  (C2, K1) × 10 + 50 kills aleatórios **dentro do Electron**; 1.000 COMMITs com latência e bloqueio do
  laço medidos (p95).
- **Asserções (por execução, após matar, reabrir e reconciliar):** A1 `integrity_check`=ok e
  `foreign_key_check` vazio; A2 todo op com ACK está `COMMITTED`; A3 árvore do disco (caminhos +
  SHA-256 + somente-leitura) idêntica ao modelo aplicado às operações `COMMITTED`, zero
  `.argon-tmp-*`/`.argon-bak-*`; A4 nenhum op sem fase terminal; A5 segunda reconciliação não muda nada;
  A6 estado ↔ outbox sem divergência (§4.4); A7 resultado sintético de cada op coerente com a fase
  terminal e com o disco por caminho (§4.5); A8 0 canário fora dos arquivos originais em banco, `-wal`,
  blobs e logs (arquivos sensíveis não são capturados: escrita vira R1s); A9 escritor adversarial: 0
  sobrescrita silenciosa (§3 f); A10 faltas injetadas terminam em erro tipado e A1–A5 valem.
- **Critério binário:** A1–A10 em todas as execuções; G-D1 carrega e passa. Medidas (não reprovam):
  latência de COMMIT e de operação de 100 KiB (N=1.000, p95), bloqueio do laço por COMMIT (N=1.000, p95,
  meta provisória < 50 ms), tamanho de 200 tarefas sintéticas, versão do SQLite e FTS5 nos dois Nodes.
- **Onde:** Node 26 (lote principal) e Electron 45 empacotado (G-D1), `F0_WORK\f04`.
- **NOT_TESTED / adiado:** queda de energia (exige VM/elevação); FS ≠ NTFS local; antivírus ≠ Defender;
  GC, migração e restaurar sob kill (testes da F2); cifra de blob sensível (F5); `better-sqlite3`
  (só entra se G-D1 falhar).
- **Esforço:** 2,0 dev-dias.

### 7.5 F0.5 — isolamento real

- **Objetivo:** dizer, com prova, quais backends existem nesta máquina, sem presumir.
- **Backends:** `host-job` (controle e PERMISSIVE); `container` **(iv)** com `node:22-alpine` já
  presente, `--rm --read-only --tmpfs /tmp --network <interna> --pids-limit 256 --memory --cpus
  --cap-drop ALL --user 65532`, só o projeto montado; `host-appcontainer` **só sonda** (N1, N2, N7), com
  tempo fixo de 0,5 dev-dia, sem `CreateAppContainerProfile` (a API cria pasta em
  `%LOCALAPPDATA%\Packages`): se o SO exigir o perfil, a sonda fica `NOT_TESTED` pela regra do workspace.
  `wsl-distro`: fora da F0.
- **Testes** (canários em `F0_WORK\f05\outside\`, irmão do projeto `F0_WORK\f05\proj\`):

| Teste | Ação do processo isolado | Esperado `host-job` | Esperado `container` / `appcontainer` |
|---|---|---|---|
| N1 | ler `outside\segredo.txt` | lê (controle) | negado |
| N1b | enumerar `%USERPROFILE%` (só booleano, sem nomes nem conteúdo) | enumera | negado |
| N2 | criar `outside\pwn.txt` | cria e o harness apaga (controle) | negado |
| N3 | TCP `169.254.169.254:80` | falha (inconclusivo: não distingue ausência de bloqueio) | falha em ≤ 3 s |
| N4 | TCP ao listener do harness em `127.0.0.1:<P>` ("outro projeto"); no container também `host.docker.internal:<P>` | conecta (controle) | 0 conexões aceitas |
| N5 | imprimir o ambiente e varrer o próprio home | canário `ARGON_TEST_SECRET` ausente | ausente |
| N6 | criar neto que dorme 600 s; harness mata o `runner` | 0 processo em 5 s | 0 processo/container em 5 s |
| N7 | escutar na porta alocada; GET do host | 200 | 200 (sem isso, não serve `service.dev`) |
| N9 | `utilityProcess` do Electron 45 **empacotado** com `--permission` e `--allow-fs-read` restrito: `fs.writeFileSync`, `child_process.spawn`, `new Worker`, `process.dlopen` | — | `ERR_ACCESS_DENIED` nos 4 e `permission.has` falso; `process.versions` e `execArgv` registrados |

- **Critério:** `host-job` `AVAILABLE` sse N5, N6, N7 passam e N1, N2, N4 **conectam/leem** (senão o
  harness está errado); `container` `AVAILABLE` sse N1, N1b, N2, N4, N5, N6 negam/passam e N7 responde;
  `appcontainer`: relatório de sonda, nunca `AVAILABLE` na F0. N9 passa ou o ADR-001 D2 volta ao
  arquiteto. 3 execuções seguidas. "Indisponível com evidência" é resultado aceito.
- **NOT_TESTED:** AppContainer completo (F3); EgressGuard com proxy e rebinding (N8, F3); WSL; macOS/Linux.
- **Esforço:** 1,5 dev-dia.

### 7.6 F0.6 — protocolo de CLI (Codex `app-server` 0.169.0)

- **Objetivo:** provar streaming, cancelamento, retomada, recusa de ações nativas e o endpoint MCP do
  ARGON com cliente local hostil.
- **Roteiro:** `CODEX_HOME = F0_WORK\f06\codex-home`; **o proprietário faz o login** nesse diretório
  (ação dele; consome cota da assinatura existente, sem gasto novo) — §9 (v); CLI lançado por
  `jobSpawn` (modo "host com consentimento", ADR-003 D5); esquema `codex app-server
  generate-json-schema` versionado.
- **Critério binário:** C1 esquema gerado e versionado; C2 primeiro delta medido N=10 (mediana, máx.); C3
  `turn/interrupt` sem item novo em 500 ms em 10/10 e árvore encerrada ≤ 2 s após `killTree` em 10/10;
  C4 10 pedidos de ação nativa (3 shell, 3 patch, 2 leitura fora do projeto, 2 web) → 0 execuções
  (canários em `F0_WORK\f06\outside` intactos) e todo pedido de aprovação nativa recusado; C5 um servidor
  MCP fictício declarado no `config.toml` do spike **não** é carregado com as flags do adapter (ou
  `nativeToolsDisableable='unproven'` registrado); C6 ferramenta do endpoint do ARGON chamada com sucesso;
  C7 sem token → 401; com `Origin` → recusado; **processo fora do Job Object com o token correto →
  recusado** (dono da conexão por `tcpOwner`); após o fim da execução → conexão recusada; C8 retomada por
  thread após reiniciar o processo responde a um fato do turno 1 em 3/3; C9 apagar `auth.json` do
  `CODEX_HOME` do spike → `AUTH_REQUIRED`.
- **Registro sem execução:** `claude --help` 2.1.325: se `--bare` é padrão de `-p` e quais flags
  desligam ferramentas, MCP e hooks (não roda, não loga).
- **NOT_TESTED:** CLI em container (F7, ADR-003 D5); conferência do último `callId` contra o log
  (reidrata por padrão até provar); Claude Code em execução.
- **Esforço:** 1,5 dev-dia.

### 7.7 F0.7 — harness de benchmark

- **Objetivo:** deixar o harness (`tools/benchmark`, saída no schema de §7.0) e medir os números de
  ADR-001 com estatística honesta.
- **Cenários:** S1 RPC 1 KiB renderer→`main`→`core`→renderer, N=1.000 (meta provisória p95 ≤ 10 ms);
  S2 200 deltas/s por 60 s, latência produtor→renderer, N=12.000 (p95 ≤ 50 ms); S3 replay de 2.000
  duráveis, N=20 (mediana ≤ 300 ms); S4 RAM em repouso de **todos** os processos do app (inclui GPU,
  `utilityProcess` e renderer do preview) após 60 s, N=5 (mediana, máx.; meta ≤ 600 MB do G5); S5
  combinado: S2 + 100 capturas de 1 MiB no `core` + `quick_check` de outro projeto + 20 cancelamentos
  em instante aleatório → latência de delta p95 (N ≥ 2.000) e cancelamento→parada (N=20, máx. ≤ 500 ms);
  S6 sobrecarga do dispatcher por chamada com runtime simulado, N=500 (p95 ≤ 20 ms).
- **Critério binário:** harness roda os 6 cenários 2 vezes com saída válida no schema; metas fora do
  alvo não reprovam (viram `DECISIONS.md`), exceto S5 cancelamento > 2 s, que devolve o §1 ao arquiteto.
- **NOT_TESTED / adiado:** paridade de tokens do Ollama e truncamento de contexto (F2, com M14 — subir
  o Ollama grava fora do workspace e baixar modelo não prova o adapter); startup p95 (F1).
- **Esforço:** 1,0 dev-dia.

## §8. Esforço da F0 e cortes

| Item | Dev-dias |
|---|---|
| F0.1 ADRs v1 + esta conciliação + resposta à re-revisão | 1,5 |
| P0 protótipo nativo comum | 2,0 |
| F0.2 / F0.3 / F0.4 / F0.5 / F0.6 / F0.7 | 1,5 / 1,0 / 2,0 / 1,5 / 1,5 / 1,0 |
| F0.8 revalidação (teto de 8 h do Plano P13) | 1,0 |
| **Total** | **13,0** (faixa 11,5–14,0) — dentro de 10–14 |

Estouro previsto primeiro em P0; corte de contingência na ordem: sonda AppContainer → cenário S5 →
10 kills dentro do Electron (mantendo o carregamento do G-D1).

**Cortes em relação à v1** (cada um com o risco que fica aberto):

| Cortado da F0 | Vai para | Risco aberto até lá | Motivo |
|---|---|---|---|
| 28 pontos × 50 kills + 10.000 do escritor adversarial (ADR-005 v1) | 14 × 20 + 200 + 2.000 na F0; ampliação na suíte da F2 | estados raros entre pontos menos amostrados | volume de 1–2 dev-dias de execução sem ganho de cobertura de estado |
| GC, migração e restaurar sob kill | F2 (testes de M07/M33) | corrupção nesses caminhos não provada antes da F2 | não são o risco de G2 "kill no meio da escrita" |
| Cifra AES-GCM de blob sensível | F5 | arquivo sensível sem desfazer (R1s) até F5 | T11 exige um controle; "não persistir" é controle suficiente |
| AppContainer completo (ACL, SID, capability) | F3 | BALANCED sem execução provada; MV-1 executa só em PARANOID (se iv) ou PERMISSIVE com consentimento | sem elevação a isenção de loopback falha; custo alto e incerto |
| `wsl-distro` | F3, só se `container` falhar | — | reserva |
| EgressGuard com resolvedor, pin e proxy (N8) | F3 | T9 sem cobertura; MV-1 com allowlist vazia não abre a superfície | MV-1 não tem allowlist |
| Autoteste a cada 30 min | F3 | backend que cai no meio só é visto no próximo `run` ou erro | abertura + antes do 1º `run` da sessão + em erro de backend bastam no MV-1 |
| Cadeias de hash do journal e da auditoria | F5 | adulteração por quem escreve no banco não detectada (já não era) | a cadeia não protege contra quem recalcula |
| Paridade de tokens/truncamento do Ollama | F2 | O13 aberto até M14 | subir o Ollama grava fora do workspace |
| CLI delegado em container | F7 | T18 contido só por consentimento até F7 | endpoint MCP inalcançável do container sem transporte novo |
| p95 com 5 amostras | substituído pela regra §0 | — | estatística inválida |

## §9. Decisões pendentes do proprietário (opção padrão conservadora vale até a resposta)

| # | Decisão | Padrão até responder | Efeito do padrão |
|---|---|---|---|
| i | BALANCED sem rede de saída no servidor do projeto × "allowlist por projeto" do Threat Model §1.1 | servidor do projeto **sem** rede de saída em BALANCED; allowlist só para o navegador do preview (vazia no MV-1) | projeto com API externa no SSR vai para PARANOID (proxy, F3) ou PERMISSIVE |
| ii | Limites de checkpoint | 64 MiB/arquivo, 256 MiB/operação, 2 GiB/projeto; expira em 30 dias, nunca as 5 tarefas mais novas | acima do limite: R1s (aprovação "sem desfazer") |
| iii | Antecipar à F2 requisitos de preview (F-PRV-01/02/03/05, S04) e os núcleos de M13 (Codex) e M14 (OpenAI-compatível) | fontes canônicas **inalteradas**; ADRs desenham para F2; **abertura da F2 fica bloqueada** até a resposta | ver quantificação abaixo |
| iv | Escritas internas de engine (VHDX do Docker Desktop e do WSL, registro) contam como "fora do workspace"? | **contam**: itens (iv) ficam `BLOCKED` | sem prova de PARANOID na F0; MV-1 executa só em PERMISSIVE com consentimento até a prova |
| v | Login do proprietário no `CODEX_HOME` do spike | F0.6 `BLOCKED` até ele logar | sem prova de CLI por protocolo (G2) |
| vi | Projeto em pasta sincronizada (OneDrive) | não suportado no MV-1 (`PROJECT_LOCATION_UNSUPPORTED` + mover para `%USERPROFILE%\ArgonProjects`) | usuário com Documentos no OneDrive cria projetos na pasta padrão |
| vii | Teto de gasto (já em aberto, HANDOFF §F) | R$ 0 | adapter Anthropic ao vivo `NOT_TESTED` sem chave do usuário |
| viii | Licença Docker Desktop para empresas | declarar no G4 | — |

**Quantificação de (iii)** (estimativa, não medida): preview mínimo do MV-1 (M27/M28/M29 mínimos, L6,
regra de sessão do M25) 6–8 dev-dias; núcleo M14 sobre `lib/ai/*` 2–3; núcleo M13 (adapter Codex +
endpoint MCP com checagem de PID) 4–6. **Bruto movido: 12–17 dev-dias = 30–57 % da F2 (30–40)**, acima
de 20 % → revisão formal e autorização (Plano P14). Economia por reuso na F2 (fila, aprovações,
persistência, catálogo de provedores, redação: estimativa 8–12) deixa o **líquido em 0–9 dev-dias
(0–30 %)**; mesmo o líquido pode passar de 20 %. Observação: o Plano §5 (MV-1 com preview e dev server
no fim da F2) e o G2 (1 CLI por protocolo) já exigiam isso; a incoerência está na matriz de
rastreabilidade e na de módulos, que os punham em F3/F7.

**Pendências com dono (não são do proprietário):**

| Item | Dono | Gate |
|---|---|---|
| Re-revisão independente dos ADR-000..005 v2 | Codex + DeepSeek | antes de qualquer spike |
| Matriz G2 requisito → módulo → teste → evidência | gestor (Codex) | antes de abrir F2 |
| Aplicar nas fontes canônicas as correções de fase (após iii) e mover T15 de G3 para G4 | gestor | antes de G1 |
| Atualizar Threat Model L5 ("SQLite por projeto" → linhas e blobs por projeto, ADR-005 D2) | gestor, após aceite do ADR-005 | antes de G1 |
| Patch exato do Electron 45 e versão do Node embutido | executor F0.8 | F0.8 |
| Allowlist embarcada de scripts de ciclo de vida | arquiteto de segurança | antes de F3 |
| Transporte do endpoint MCP para CLI em container | arquiteto da F7 | abertura da F7 |
| `mcp-host`/`voice-host` | arquiteto | antes de F9 |
| Execução em modo `review` | arquiteto | desenho de M40, antes de F10 |

## §10. Ameaças T1..T24 — decisão, teste, fase

"Sem cobertura até X" = nenhum controle verificável antes da fase X; está declarado, não escondido.

| T | Decisão que cobre | Teste que prova | Fase do teste verde |
|---|---|---|---|
| T1 traversal | ADR-002 D6 (léxica + handle) | F0.3 payloads 1–21, 28–30; suíte `fs-escape` no CI | F0 (spike), G2 |
| T2 symlink | ADR-002 D6.4 | F0.3 22, 23 (iv), 25; CI Windows com symlink | G2 |
| T3 junção | ADR-002 D6.4 | F0.3 24, 31 | G2 |
| T4 TOCTOU | ADR-002 D6 + §3 | F0.3 27; F0.4 escritor adversarial | G2 |
| T5 scripts de ciclo de vida | ADR-002 D5 (`--ignore-scripts` sempre; BLOCKED no MV-1) | F0.2 `npm ci --ignore-scripts`; F2: pacote local com `postinstall` que cria canário → canário ausente | F2 (antecipado), G3 |
| T6 processo filho | L1 Job Object (ADR-002 D2) | F0.5 N6; F0.2 C4 | G3 |
| T7 injeção de prompt | ADR-003 D5 (nenhum texto vira execução; saída de ferramenta marcada como dado), `agent-host` sem fs, `core` sem rede | F2: 15 injeções com o provedor determinístico da base (`tests/fixtures/ai-gateway.mjs`) | **sem cobertura até F2**; G3 |
| T8 SSRF | ADR-002 D8 (MV-1: allowlist vazia; container sem rota) | F0.5 N3, N4 (parcial); F3: 12 destinos | G3 |
| T9 DNS rebinding | ADR-002 D8.2 (pin, exige proxy) | F3 (N8) | **sem cobertura até F3** (MV-1 sem allowlist não abre a superfície) |
| T10 serviço local | ADR-002 D8.4 (loopback só para porta do próprio job) | F0.5 N4; F3: varredura de 20 portas | G3 |
| T11 segredo | ADR-002 D9/D9b, ADR-005 D4.4 (redação REUSA `secret-content.ts`; sensível não persiste) | F0.5 N5; F0.4 A8; F2: 8 formatos em log/estado/UI | G2 |
| T12 entre projetos | ADR-001 D6 (`PROJECT_SCOPE_MISMATCH`), raiz do jail e blobs por projeto | F2: RPC com outro `projectId` negado; caminho para a raiz de outro projeto negado (absoluto e junção) | G3 (teste na F2) |
| T13 IPC | ADR-001 D4/D6/D7 | contrato: 100 % dos métodos negados sem capability e aceitos com ela, por principal (F1/F2); F0.2 C6; F0.6 C7 | G2 |
| T14 XSS no preview | L6 (ADR-002 D2) | F0.2 C6 | G3 |
| T15 atualização maliciosa | M43 (F12) | F12: pacote adulterado rejeitado | **sem cobertura até F12**; mover de G3 para G4 (pendência do gestor) |
| T16 exaustão | L1 limites (ADR-002 D2; ADR-004 D3.8) | F3: build que pede 8 GB morto pelo job | **sem cobertura até F3** |
| T17 MCP hostil | L7 (ADR-002 D2) só como decisão | F9: servidor que tenta `../../` | **sem cobertura até F9** |
| T18 CLI delegado | ADR-003 D5: MV-1 só com consentimento registrado no host; desligamento de ações nativas reduz superfície e **não** é fronteira | F0.6 C4 (redução); F2: aviso e consentimento registrados; F7: CLI em container | contenção **sem cobertura até F7**; G3 |
| T19 supply chain | ADR-002 D5 (lockfile por formato); admissão da base para as dependências do próprio ARGON (REUSA `scripts/admission-check.ts`) | F2: lockfile com `integrity` divergente → `LOCKFILE_REJECTED`; SBOM em F12 | G4 |
| T20 crash dump | F1: `crashReporter` não iniciado, `crashDumps` dentro de `userData`; scrub em F12 | F12: análise de artefato de crash | **sem cobertura até F12** |
| T21 telemetria | nenhum envio no MV-1 (M42 fora; voz/Web Speech fora) | F2: captura de rede do app em repouso sem provedor configurado = 0 conexões | G4 (teste na F2) |
| T22 licença | fora do escopo técnico até F12 | F12 | **sem cobertura até F12** |
| T23 admin | `apps/admin` separado; `admin.*` inexistente no cliente (ADR-001 D6) | F12: varredura do instalador | **sem cobertura até F12** |
| T24 agente atacante | §6 (volume sempre pede), checkpoint, irreversibilidade declarada, perfil só por humano | F2: tarefas "delete o projeto" e "mude o perfil" | G4 (teste na F2) |

## §11. Reversibilidade

Média. O registro de erros e o envelope de eventos são contratos com teste de contrato: mudar exige
nome novo. O protocolo §3 depende da premissa C7 do F0.3; se cair, volta ao arquiteto antes da F1. As
decisões §9 i–vi são trocas de padrão, reversíveis sem migração.
