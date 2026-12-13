# ADR-005 — Estado e journal

Status: **ACEITO v2** · Data 2026-12-10 ·
v1: arquiteto de dados (Claude Sonnet) · v2 conciliada: arquiteto-chefe (Claude Opus) ·
Módulos: M07, M33 (também M08, M45, M42) · Contrato: C6

Comum e **não redefinido aqui** (ADR-000): dono do banco = `core` (§1), erros de estado (§2),
**protocolo de escrita atômica** (§3), outbox/cursor/resultado sintético (§4), `exec_record`,
`project_policy`, `project_deps_state` (§5), política de aprovação (§6), **spike F0.4** (§7.4), limites
de checkpoint pendentes (§9 ii), ameaças (§10). Este ADR é dono de: motor e PRAGMAs, topologia, esquema
das tabelas de estado, checkpoint e blobs, fases do journal de operações e reconciliação, execução,
concorrência, retenção e migrações.

## Contexto

Promessas: checkpoint antes de cada mutação; desfazer uma tarefa byte a byte; `kill` no meio da escrita
sem corromper arquivo nem estado (G2, S10, F-AGT-04, F-CHT-02, F-CHT-07).

**Base real (`e50c9b3`):** um banco `node:sqlite` (`DatabaseSync`) em
`~/.open-lovable/state.sqlite3` (`lib/projects/store.ts:323-339`), com `busy_timeout=5000`,
`foreign_keys=ON`, `journal_mode=WAL`, `synchronous=FULL` (`:76`), migrações aditivas e transacionais
por `user_version` com checagem de FK em reconstrução (`:74-87`, `lib/projects/schema.ts`: 9 versões),
transações só síncronas (`:94-99`). O projeto vive como **snapshot JSON no banco** (`projects.snapshot`,
`revisions` com sha256 e `restore` transacional), limitado a 300 arquivos, 8 MiB, 1 MiB por arquivo e
caminhos ASCII. A fila durável (`runs`, `run_controls`, `run_journal` por run, `worker_leases`,
`run_limits`, `run_approvals`, `run_grants`, gatilhos de imutabilidade) e a reconciliação
(`RunQueue.reconcile`) estão prontas e testadas (414 testes verdes, `docs/handoff/06`). Não há disco do
projeto, checkpoint de disco, journal de operação de arquivo nem outbox geral.

## Decisão

### D1. Motor — REUSA `node:sqlite` da base (SUBSTITUI a proposta `better-sqlite3` da v1)

1. `node:sqlite` (`DatabaseSync`), como a base, atrás de uma camada fina `StateDriver` (`open, exec,
   prepare, transaction, pragma, close`; ADAPTA o que `ProjectStore` já faz). Motivo: a base já roda e
   testa com ele (migrações, transações, fila); `better-sqlite3` exigiria binário nativo por ABI do
   Electron sem ganho demonstrado. O argumento da v1 ("sem `pragma`/`backup`/`transaction` prontos") não
   se sustenta: a base implementa transação e PRAGMAs sobre `DatabaseSync`, e o backup é `VACUUM INTO`.
2. **Gate G-D1:** `node:sqlite` carrega e passa a suíte do F0.4 **no `utilityProcess` `core` do
   Electron 45 empacotado** (não no `main`, que não abre banco; corrige Codex B2 e DeepSeek B2.2).
   Falhou → plano B `better-sqlite3` atrás do mesmo `StateDriver` (compilador MSVC presente) e o gate é
   refeito.
3. Exigências verificadas na abertura: versão do SQLite com `STRICT`, `RETURNING`, JSON1; FTS5 sondado
   (sem FTS5, busca por `LIKE` indexado — FTS é F5 de qualquer forma).
4. PRAGMAs por conexão: os quatro da base (REUSA) + `trusted_schema=OFF` + `wal_autocheckpoint=1000`.
   `synchronous=FULL` é o ponto de durabilidade do protocolo.
5. Uma conexão de escrita, no `core`. Manutenção (`quick_check`, `VACUUM INTO`, hash, varredura) em
   `worker_thread` do `core` com conexão de **leitura** própria (ADR-000 §1, caminho 4).

### D2. Topologia — ADAPTA: um banco com linhas por projeto + blobs por projeto

1. **Um banco** `argon.db` em `dataRoot` (padrão `%LOCALAPPDATA%\Argon\data`; nunca Roaming nem pasta
   sincronizada; SUBSTITUI o caminho `~/.open-lovable` da base). Motivo: a fila, as aprovações e as
   concessões da base ligam run, projeto e aprovação na **mesma transação**; com um banco por projeto o
   SQLite em WAL não dá atomicidade entre arquivos anexados, e a fila (um worker para todos os projetos)
   teria de varrer N bancos. Isolamento entre projetos é feito por escopo verificado (ADR-001 D6), raiz
   do jail e blobs por projeto, não por arquivo de banco.
   **Desvio declarado do Threat Model L5** ("SQLite por projeto"): fica "linhas e blobs por projeto,
   escopo verificado no gateway e no dispatcher". Riscos: corrupção atinge todos os projetos (mitigado
   por `quick_check` na abertura, backup antes de migrar e `RECOVERY_REQUIRED`); um escritor para todos
   (já era um worker para todos na base). Reabrir na F5 se o volume de tarefas pedir. Atualizar o TM é
   pendência do gestor (ADR-000 §9).
2. Disco: `dataRoot/argon.db` (+`-wal`, `-shm`), `dataRoot/projects/<project_id>/blobs/{tmp/,
   sha256/ab/cd/<hex>}`, `dataRoot/backup/`.
3. O estado **não** mora na pasta do projeto. Nela ficam só `.argon-project` (JSON com `project_id` e
   `format`) e, por ser configuração versionada do projeto, `argon.services.json` (ADR-004 D1). O jail
   protege `.argon-project`, `.argon-tmp-*`, `.argon-bak-*` (ADR-002 D6).
4. Mover a pasta → `missing`; `project.relink` aceita se o marcador tiver o mesmo `project_id`. Copiar →
   "é uma cópia": `project_id` novo, estado vazio. Apagar fora do app → `missing`, estado 30 dias.
   Remover pelo app → lixeira (`shell.trashItem` só se o usuário pedir); o app nunca apaga a pasta.
5. Instância única (`app.requestSingleInstanceLock`); o lease de escrita por projeto é mutex FIFO no
   `core` (único processo escritor).

### D3. Esquema — REUSA as tabelas da base e ACRESCENTA as de disco

**REUSA (migrações 1–9 da base, inalteradas):** `projects`, `runs`, `messages`, `run_controls`,
`run_journal` (substituída por `event_outbox` na migração 10, com cópia), `run_limits`, `run_approvals`,
`run_grants`, `worker_leases`, `execution_claims`, `workspaces`/`workspace_members` (modo `individual`),
`provider_settings` (ciphertext; chave no cofre, ADR-002 D9b), `project_documents`, `project_images`.
O app desktop começa com banco novo; as migrações da base rodam do 1.

**ADAPTA:**
- `runs` = **tarefa**. `inputs.mode` passa a aceitar `chat|plan|build|review|restore|maintenance` (é
  JSON; muda o zod de `lib/runs/queue.ts`). Estados da base mantidos (`QUEUED` … `INTERRUPTED`).
- `messages` = **log canônico** (ADR-003 D4): migração 11 reconstrói com `role` ∪ `'tool'`, `run_id`,
  `seq` por run, `parts_json` (JSON validado), `origin` (`argon`|`runtime_mirror`), `tokens`.
- `projects.snapshot` e `revisions` **deixam de ser a fonte de verdade** (SUBSTITUI, necessidade
  demonstrada: o dev server precisa de arquivos reais — capacidades 6–7 do MV-1; o desfazer do G2 é
  byte a byte no disco; os limites do snapshot — 300 arquivos, 8 MiB, caminhos ASCII — não cabem em
  projeto real). O disco é a verdade; `RunQueue.enqueue` congela contexto lido do disco pelo jail (mesmo
  teto de 2 MiB, REUSA o digest de integridade do `frozen_input`); `RunQueue.accept` passa a submeter a
  proposta como chamadas `fs.write`/`fs.delete` ao dispatcher (cada uma com checkpoint, ADR-000 §3) em
  vez de gravar `revisions`. `revisions` fica sem escrita nova (só leitura de dados antigos, se houver).

**NOVO (DDL final em `NNNN_*.sql`; tabelas `STRICT`; IDs ULID; tempo em ms UTC; caminho relativo NFC):**

```sql
CREATE TABLE tool_call(id TEXT PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id),
  project_id TEXT NOT NULL REFERENCES projects(id), message_id TEXT REFERENCES messages(id),
  seq INTEGER NOT NULL, tool TEXT NOT NULL, tool_version INTEGER NOT NULL, via TEXT NOT NULL,
  mode TEXT NOT NULL, risk_class TEXT NOT NULL,                 -- ADR-000 §6
  args_redacted_json TEXT NOT NULL, args_sha256 TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN('requested','approved','denied','running','committed','failed','aborted','interrupted')),
  reversibility TEXT NOT NULL CHECK(reversibility IN('readonly','full','partial','none')),
  gates_json TEXT NOT NULL,                                     -- decisão de cada porta com motivo
  approval_id TEXT REFERENCES run_approvals(id), checkpoint_id TEXT,
  result_redacted_json TEXT, result_blob TEXT, error_code TEXT, op_id TEXT,
  started_at INTEGER, ended_at INTEGER, UNIQUE(run_id, seq));
CREATE TABLE op_journal(seq INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL,
  project_id TEXT NOT NULL, tool_call_id TEXT REFERENCES tool_call(id),
  phase TEXT NOT NULL CHECK(phase IN('INTENT','COMMITTED','ABORTED','ROLLED_BACK','CONFLICT','UNRECOVERABLE','RECONCILE_SUMMARY')),
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json)), ts INTEGER NOT NULL);
CREATE INDEX op_journal_op ON op_journal(op_id, seq);
CREATE TRIGGER op_journal_nu BEFORE UPDATE ON op_journal BEGIN SELECT RAISE(ABORT,'append-only'); END;
CREATE TRIGGER op_journal_nd BEFORE DELETE ON op_journal BEGIN SELECT RAISE(ABORT,'append-only'); END;
CREATE TABLE checkpoint(id TEXT PRIMARY KEY, project_id TEXT NOT NULL, run_id TEXT NOT NULL REFERENCES runs(id),
  tool_call_id TEXT REFERENCES tool_call(id), op_id TEXT NOT NULL UNIQUE, seq_in_run INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN('step','pre_restore','exec_source')),
  status TEXT NOT NULL CHECK(status IN('pending','committed','aborted','conflict','expired','unavailable')),
  coverage TEXT NOT NULL CHECK(coverage IN('full','partial','metadata_only')), created_at INTEGER NOT NULL);
CREATE TABLE checkpoint_entry(id INTEGER PRIMARY KEY, checkpoint_id TEXT NOT NULL REFERENCES checkpoint(id),
  ord INTEGER NOT NULL, path TEXT NOT NULL, path_key TEXT NOT NULL, pair_ord INTEGER,   -- rename: aponta o par
  action TEXT NOT NULL CHECK(action IN('modify','create','delete','rename_from','rename_to','dir_create','dir_delete','exec_observed')),
  before_kind TEXT CHECK(before_kind IN('absent','file','dir')), before_hash TEXT, before_size INTEGER, before_attrs TEXT,
  after_kind TEXT CHECK(after_kind IN('absent','file','dir')), after_hash TEXT, after_size INTEGER, after_attrs TEXT,
  tmp_name TEXT, bak_name TEXT, drift INTEGER NOT NULL DEFAULT 0, UNIQUE(checkpoint_id, ord));
CREATE TABLE blob(project_id TEXT NOT NULL, hash TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN('content','log','attachment','screenshot')),
  size INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(project_id, hash));
CREATE TABLE preview_login_script(project_id TEXT NOT NULL, service_id TEXT NOT NULL,
  script_json TEXT NOT NULL CHECK(json_valid(script_json)), updated_at INTEGER NOT NULL, PRIMARY KEY(project_id, service_id));
-- e, definidas em ADR-000: event_outbox (§4.1), exec_record (§5.1), project_policy (§5.2), project_deps_state (§5.3)
-- F5: version, version_entry, goal, goal_item, goal_checkpoint, goal_decision, goal_blocked (como na v1, D3.1 da v1 mantido)
```

Symlink não é capturado nem criado pelo broker (o jail recusa escrita por reparse point), por isso sai
`before_kind='symlink'` da v1. Cadeia de hash no journal: F5 (ADR-000 §8).

### D4. Checkpoint e blobs — NOVO (a base só tem `revisions` no banco)

1. Hash SHA-256 (`node:crypto`), em fluxo de 1 MiB, dos bytes **efetivamente copiados**.
2. Layout `blobs/sha256/<2>/<2>/<64>`; escrita `blobs/tmp/<op_id>.<n>` → `fsync` → `rename` (é o
   diretório do ARGON, não o jail; `fs` do Node serve); dedup; blob imutável; nunca hardlink/reflink;
   restaurar rehasheia (`BLOB_CORRUPT` → entrada `unavailable`).
3. Limites: ADR-000 §9 (ii); acima → `CHECKPOINT_TOO_LARGE` e só com aprovação "sem desfazer" (R1s,
   `coverage='metadata_only'`, `reversibility='none'`). `DISK_LOW` abaixo de max(1 GiB, 2× a operação).
4. **Arquivo sensível** (`.env*`, `*.pem`, `*.key`, `id_*`, `*.pfx`, `.npmrc`, `credentials*.json`,
   configurável, ou detector de `secret-content.ts` nos primeiros 1 MiB): **não é capturado no MV-1**; a
   escrita é R1s (aprovação, sem desfazer). Cifra AES-256-GCM com chave por projeto: F5 (corte da F0,
   ADR-000 §8).
5. Granularidade: um checkpoint por chamada de ferramenta que muda algo (`kind='step'`), uma entrada por
   caminho, agrupado pela tarefa (`run_id`). A unidade do usuário é a tarefa; restaurar aceita qualquer
   passo.
6. Captura antes de cada mutação: existência e tipo; conteúdo (blob), tamanho, atributos
   (somente-leitura/oculto). Renomear = par `rename_from`/`rename_to` ligado por `pair_ord` (o destino
   sobrescrito também é capturado). Excluir diretório = decomposto em entradas, de baixo para cima. Não
   preservados (declarado na UI): mtime/ctime, ACL, dono, ADS, hardlinks.
7. Captura estável: tamanho/mtime mudam durante a cópia → até 3 tentativas → `BEFORE_UNSTABLE`.
8. **Restaurar** = tarefa `kind='restore'`: (1) plano sem tocar no disco, por caminho: `LIMPO` (atual =
   esperado), `JA_FEITO` (atual = alvo), `CONFLITO`, `BLOB_AUSENTE`; (2) conflito nunca é resolvido
   sozinho (manter, restaurar mesmo assim, ou salvar ao lado `nome.argon-conflito-<ts>.ext`); sem humano:
   manter e relatar; (3) execução pelo ADR-000 §3, com checkpoint `pre_restore` antes (refazer de graça;
   queda no meio é retomável: o plano refeito marca `JA_FEITO`). (4) **Corrige DeepSeek (obs.):**
   entrada com `drift=1` é `CONFLITO` só se o disco ≠ esperado; disco = esperado → `LIMPO`.
9. Git é independente: checkpoint não usa git.

### D5. Journal de operações e reconciliação — NOVO; integra `RunQueue.reconcile` (REUSA)

1. Protocolo de escrita: **ADR-000 §3** (não redefinido). Fases terminais: `COMMITTED`, `ABORTED`
   (nada aplicado), `ROLLED_BACK` (aplicado e desfeito), `CONFLICT` (não dá para desfazer sem sobrescrever
   algo desconhecido, ou reparo bloqueado), `UNRECOVERABLE` (operação sem dados de desfazer interrompida).
   Mapeamento para o resultado sintético: ADR-000 §4.5. **Não há roll-forward** (o conteúdo novo não é
   guardado; só o hash).
2. Durabilidade declarada: `kill`/`TerminateProcess` coberto. Queda de energia: banco durável (WAL +
   `FULL`), temporário com flush; `rename` sem `fsync` de diretório no Windows é melhor esforço; por isso
   a reconciliação decide por **hash do disco**. Queda de energia: `NOT_TESTED`.
3. **Reconciliação na partida do `core`**, antes de a UI abrir projetos:
   - **A.** Instância única garantida pelo `main`. **B.** Abre o banco (WAL se recupera);
     `quick_check` em `worker_thread`; falha → `RECOVERY_REQUIRED`, oferece o último backup, não inicia
     tarefas. **C.** Migra (com backup, D9).
   - **D.** Fila: REUSA `RunQueue.reconcile` (run `RUNNING` sem lease → `QUEUED` se seguro, senão
     `INTERRUPTED` com `MODEL_OUTCOME_UNCERTAIN`; aprovações pendentes expiram).
   - **E. Operações de disco abertas** (`op_id` sem fase terminal), da mais nova para a mais antiga, por
     entrada, sempre conferindo o hash antes de agir (idempotente):

| Disco | Ação | Entrada |
|---|---|---|
| igual ao "antes" (ou ausente se `absent`) | apaga `tmp_name`/`bak_name` próprios se existirem | nada a desfazer |
| igual ao "depois" ≠ "antes" | restaura o "antes" pelo ADR-000 §3 (do blob; se `absent`, exclui) | desfeita |
| ausente, `bak_name` existe com o hash "antes" (queda entre W8a e W8b) | renomeia a reserva de volta ao nome | desfeita |
| igual a nenhum dos dois | não toca; apaga só temporário/reserva próprios conferidos por hash | conflito |
| precisa restaurar e o blob falta ou não confere | não toca | conflito (`BLOB_MISSING`/`BLOB_CORRUPT`) |
| reparo encontra `TARGET_LOCKED` após o retry | não toca | conflito (`TARGET_LOCKED`) — terminal, não reabre a cada partida |
| par de rename | avaliado **como par**: `de` ausente e `para` = conteúdo movido → move de volta e recria o destino sobrescrito; `de` recriado pelo usuário ou `para` ≠ movido → conflito do par, nada apagado | desfeita / conflito |
| `coverage='metadata_only'` | não toca; lista os caminhos | `UNRECOVERABLE` |

     Resultado: todas "nada a desfazer" → `ABORTED`; alguma desfeita e nenhum conflito → `ROLLED_BACK`;
     algum conflito → `CONFLICT`; metadata-only → `UNRECOVERABLE`. A linha terminal é gravada depois do
     reparo, na mesma transação que marca `checkpoint`, `tool_call=interrupted`, o evento no outbox e o
     resultado sintético no log canônico. Queda durante a reconciliação repete de E sem efeito colateral.
   - **F.** Varre só os diretórios citados nos `INTENT` abertos (`tmp_name`/`bak_name`) e `blobs/tmp/*`
     anteriores à sessão.
   - **G.** Processos: `exec_record` aberto (ADR-000 §5.1).
   - **H.** Tarefas de mutação `RUNNING` → `INTERRUPTED`; `QUEUED` e `AWAITING_*` permanecem.
   - **I.** Confere existência e tamanho dos blobs dos últimos 20 checkpoints; ausente → `unavailable`.
   - **J.** `RECONCILE_SUMMARY` + relatório à UI (o usuário vê o que a queda causou).

### D6. Execução (`exec.script`, `exec.install`, serviços) — NOVO

1. Execução não é reversível e o produto não finge: `reversibility='partial'|'none'`, selo
   "Irreversível: efeitos fora dos arquivos-fonte não são desfeitos" antes da aprovação e na linha do
   tempo.
2. Antes: checkpoint `exec_source` do conjunto-fonte (sem `node_modules`, `.git`, `dist`, `build`,
   `.next`, `.venv`, caches; teto 20.000 arquivos / 256 MiB, cache de hash, em `worker_thread`). Teto
   estourado → `coverage='partial'`, o aviso lista as pastas de fora e os arquivos fora da captura ficam
   marcados "não desfazível".
3. Depois: cada arquivo capturado que mudou vira `exec_observed` e vai a
   `exec_record.changed_paths_json`; desfazer restaura esses arquivos pelo plano D4.8. Não desfeitos (a UI
   diz): `node_modules` e saídas de build, rede, bancos externos, processos, arquivos fora do projeto.
   Desfazer `exec.install` restaura `package.json`/lockfile e marca `project_deps_state='stale'`
   (ADR-000 §5.3).
4. Queda durante execução: mata o processo (D5.G), `INTERRUPTED`, sem reversão automática; oferece
   "restaurar arquivos-fonte" pelo plano de conflitos. `stdout`/`stderr` em blobs `kind='log'` redigidos.

### D7. Concorrência — REUSA a regra da base

1. Uma tarefa ativa por projeto (`one_active_project_run`, índice único da base) e um `RUNNING` por vez
   no app (o `claim` da base só pega trabalho se nada está `RUNNING`). No MV-1 isso vale também para
   `chat`/`plan` (sem paralelismo; relaxar na F5).
2. Lease de escrita por projeto no `core` (mutex FIFO), por chamada de ferramenta.
3. Edição externa: detectada em W7/W8b (ADR-000 §3) e na captura (`drift`); o app não impede o usuário
   de editar.
4. Worktrees paralelos (F11): projeto filho com raiz e lease próprios.

### D8. Retenção, GC, exportação — fases — NOVO (política de ciclo de vida do ARGON; adapta a manutenção da base)

- **F2:** expiração simples (ADR-000 §9 ii): checkpoint expirado vira `status='expired'`, linhas ficam
  como auditoria, UI diz "não desfazível"; blobs sem referência apagados na manutenção, com 24 h de
  carência. Busca por `LIKE` indexado.
- **F5:** GC marca-e-varre completo, retenção por três critérios, exportação NDJSON do log de
  ferramentas (redação de novo na saída), FTS5, `version`/`version_entry`, cadeias de hash.

### D9. Migrações — REUSA o mecanismo da base, ADAPTA o backup

Aditivas, transacionais, por `user_version`, migração aplicada nunca é editada, FK conferida em
reconstrução (REUSA `ProjectStore`). Acrescenta: `VACUUM INTO backup/pre-v<N>-<ts>.db` antes de migrar
banco com dados (guarda os 3 últimos; em `worker_thread`); versão do banco maior que a do app →
`SCHEMA_TOO_NEW` (abre só leitura). Só para frente; voltar versão = restaurar backup. CI falha com número
de migração duplicado. ARGON começa na migração 10 (outbox), 11 (`messages`), 12 (tabelas de disco e
ADR-000 §5).

## Alternativas consideradas

| Alternativa | Motivo da rejeição |
|---|---|
| `better-sqlite3` como primário (v1) | binário nativo por ABI do Electron sem ganho; a base já funciona com `node:sqlite`; fica como plano B do G-D1 |
| Um banco por projeto + `app.db` (v1) | sem atomicidade entre bancos em WAL; fila da base é global; varredura de N bancos (D2.1) |
| Manter o snapshot no banco como verdade | o dev server precisa de arquivos reais; desfazer byte a byte é no disco; limites do snapshot |
| Store JSON (Nexus) / estado em `global.*` (Open Lovable `main`) | sem transação; mistura projetos |
| Estado na pasta do projeto | vaza histórico ao copiar/zipar/commitar; exige exceção no jail |
| Journal em NDJSON separado | duas fontes de verdade sem atomicidade |
| Git/shadow repo como checkpoint | Git só em F6; ruim com binário; não cobre arquivo ignorado |
| Roll-forward na reconciliação | dobraria o espaço e deixaria o disco adiante do que o modelo viu |
| `fs.rename` do Node com CAS por `stat` (v1) | janela W6–W7 com perda silenciosa (Codex B7); substituído pelo ADR-000 §3 |

## Consequências

- Todo `COMMIT` custa um `fsync`; a mutação soma 2 do banco + flush do temporário; fora do laço de
  streaming (ADR-000 §1).
- Um banco para todos os projetos: corrupção tem raio maior; mitigação por `quick_check`, backup e
  reconciliação; desvio do TM L5 registrado.
- O desfazer é honesto, não universal (execução, `node_modules`, efeitos externos, arquivos sensíveis no
  MV-1).
- A fila, as aprovações e as migrações da base são reaproveitadas; muda a fonte de verdade dos arquivos.

## Requisitos e ameaças

F-AGT-01, F-AGT-04, F-AGT-02 (cursor pelo outbox, ADR-000 §4), F-CHT-01..03, F-CHT-06 (F5 com FTS),
F-CHT-07, F-PRJ-04, F-PRJ-05, F-PRJ-07, F-SYS-01..04, S09 (F5), S10, S19, S23, S27, S32 (F5). Gates: G2
(kill sem corrupção, restore byte a byte), G3 (F5). Ameaças: T4 (com ADR-000 §3), T6 (D5.G), T11 (D4.4 e
redação), T12 (escopo + blobs por projeto), T24 (checkpoint e irreversibilidade declarada). **Corrigido da
v1:** T20 não é coberto aqui (ADR-000 §10).

## Spike

F0.4 (ADR-000 §7.4): definição única, gate G-D1 no `core`, outbox e resultado sintético.

## Em aberto

ADR-000 §9 (ii) limites. Pendências: queda de energia (VM com reset, exige elevação: `NOT_TESTED` até
haver ambiente); espelho NDJSON e reconstrução do workspace (S32, F5); contrato das ferramentas git
(F6); segredo em arquivo comum não detectado fica em claro no blob (proprietário aceita ou amplia a
lista, G1).

## Reversibilidade

Média. Trocar o binding é barato (`StateDriver`). Separar o banco por projeto depois de dados reais
exige exportar e reimportar por projeto (custo médio; decisão revisitável na F5). Mudar o formato do
journal ou do blob: `.argon-project.format` e migração para frente.
