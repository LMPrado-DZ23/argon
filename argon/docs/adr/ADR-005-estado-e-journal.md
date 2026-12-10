# ADR-005 — Estado e journal

**Status:** PROPOSTO (aguarda revisão independente) · **Data:** 2026-12-10 · **Autor:** arquiteto de dados (Claude Sonnet)
**Módulos:** M07 state-store, M33 checkpoints (também M08, M45, M42) · **Contrato:** C6 · **Spike:** F0.4 · **Relaciona-se com:** ADR-001 (RPC/processos), ADR-002 (jail, cofre, perfis), ADR-003 (runtime), ADR-004 (preview)

## Contexto

O ARGON deixa um agente alterar um projeto real do usuário só pelo broker. Três promessas dependem deste ADR: (1) cada mutação tem checkpoint antes de acontecer; (2) o usuário desfaz uma tarefa inteira e volta byte a byte; (3) `kill -9` no meio de uma escrita não corrompe arquivo nem estado (G2; S10; F-AGT-04; F-CHT-02; F-CHT-07).

Fatos e restrições (todos lidos nas fontes, nenhum reexecutado aqui):
- Goal Master §7 fixa SQLite e 5 tabelas do PRODUCT_GOAL (nascem em F5). M07 diz "SQLite + journal; reconciliação"; THREAT_MODEL L5/T12 diz "SQLite por projeto". Os dois textos divergem e o ADR decide.
- `better-sqlite3` 13.2.0 exige Node >= 22; o binário pré-compilado para o ABI do Electron 45 está NOT_VERIFIED (REVALIDACAO.md). Node local v26.13.0 não prova o que o Electron embute.
- O Nexus guarda estado em JSON e executa `project_action`/`project_script` com `checkpoint=false` (03 §14). O Open Lovable guarda conversa e sandbox em `global.*` (04 §3d, C1). São dívidas a não repetir.
- Ambiente-alvo: Windows 11, NTFS, antivírus ativo, editores e indexadores abrindo arquivos do projeto ao mesmo tempo. Windows não tem `fsync` de diretório pelo Node.
- Segredo nunca em claro em banco, journal, checkpoint ou log (Goal Master §1.1; T11).

## Decisão

### D1. Motor
- **D1.1** SQLite com `better-sqlite3` (síncrono, MIT, já listado em M07), acessado **só** por uma camada fina `StateDriver` (`open, exec, prepare, transaction, pragma, backup, close`). Nenhum módulo importa o binding direto.
- **D1.2** Plano B pronto: `node:sqlite` embutido (zero binário nativo) atrás do mesmo `StateDriver`. Vira primário se o gate G-D1 falhar.
- **D1.3** Gate G-D1 (roda no spike F0.4): o binding carrega **dentro do main do Electron 45.x** no Windows x64, a partir do app empacotado (`asar` com `asarUnpack` do `.node`), e passa a suíte inteira do spike. "Carrega no Node 26 local" não vale. Se não houver binário pré-compilado, vale compilar em CI (Python 3.13 existe; compilador C++ a confirmar) e o resultado entra no relatório.
- **D1.4** Exigências do SQLite embutido, verificadas na abertura (`select sqlite_version()`, sondagem de recurso): >= 3.37 (tabelas `STRICT`), `RETURNING`, JSON1, FTS5. Sem FTS5 a busca de F-CHT-06 cai para `LIKE` indexado (decisão no spike).
- **D1.5** PRAGMAs obrigatórios por conexão: `journal_mode=WAL`, `synchronous=FULL`, `foreign_keys=ON`, `busy_timeout=5000`, `trusted_schema=OFF`, `wal_autocheckpoint=1000`. `FULL` é obrigatório: o COMMIT do journal é o ponto de durabilidade do protocolo.
- **D1.6** Uma única conexão de escrita por banco, no processo que também executa o broker. Se ADR-001 puser o broker em `utilityProcess`, banco e blob store vão juntos. O spike mede o bloqueio do event loop por COMMIT (critério em "Spike").

### D2. Topologia
- **D2.1** Dois níveis. **Global** `app.db`: registro de projetos, configurações não secretas, referências de credencial (sem valor), uso agregado. **Por projeto** `state.db`: tarefas, conversa, chamadas de ferramenta, journal, checkpoints, anexos, versões, goal (F5). Não existe banco com dados de dois projetos (T12, L5).
- **D2.2** Disco (`dataRoot`, padrão `%LOCALAPPDATA%\Argon\data`; macOS `~/Library/Application Support/Argon`; Linux `$XDG_DATA_HOME/argon`). Nunca em Roaming nem em pasta sincronizada (OneDrive, Dropbox, UNC).
  ```
  dataRoot/app.db  (+ -wal, -shm)      dataRoot/keys/<project_id>.dek   (chave de dados, embrulhada pelo cofre M17)
  dataRoot/projects/<project_id>/state.db   blobs/{tmp/, sha256/ab/cd/<hex>, enc/<hmac>}   backup/   state.lock
  ```
- **D2.3** O estado **não** mora na pasta do projeto. Na raiz do projeto fica só `.argon-project` (JSON com `project_id` e `format`, sem segredo). Motivo: a pasta é copiada, zipada, commitada e enviada a deploy; histórico de conversa e blobs lá vazariam, e o jail teria de abrir exceção para o agente não adulterar o próprio journal. O jail (ADR-002) deve negar ao agente `.argon-project` e `.argon-tmp-*`.
- **D2.4** Mover a pasta: `root_path` fica velho, `status='missing'`. O usuário aponta a nova pasta (`project.relink`); o app aceita se o `project_id` do marcador for o mesmo. Nada se perde.
- **D2.5** Copiar a pasta: ao abrir uma pasta cujo marcador tem `project_id` já registrado em **outro** caminho que ainda existe, o app oferece "é uma cópia": cria `project_id` novo, estado vazio, reescreve o marcador da cópia. Histórico não se copia.
- **D2.6** Apagar a pasta fora do app: `status='missing'`; o estado fica 30 dias e depois é apagado pelo GC (D7). Remover pelo app: `status='trashed'` (restaurável, F-PRJ-04); a pasta do usuário só sai se ele pedir, e então por `shell.trashItem` (Lixeira do SO). O app nunca apaga a pasta do usuário.
- **D2.7** Operações que tocam os dois níveis (criar, remover, relink) usam estados intermediários em `project.status` (`creating`, `removing`) e o reconciliador (D5.7 passo G) conclui ou desfaz. Ordem: primeiro o diretório de estado, depois a linha `active`.
- **D2.8** Instância única (`app.requestSingleInstanceLock`) e `state.lock` por projeto (criação exclusiva com `pid` + hora de início do processo; lock de processo morto é tomado por quem abre e conta como "encerramento sujo").

### D3. Esquema (especificação; o DDL final vai para `0001_*.sql`)
IDs: ULID em `TEXT`. Tempo: `INTEGER` ms UTC. Caminhos: relativos à raiz, `/`, NFC; `path_key` em minúsculas dobradas quando o volume ignora caixa. Todas as tabelas `STRICT`. JSON validado por `CHECK(json_valid(...))`. Fase `F5` = a tabela só nasce nessa fase.
```sql
-- GLOBAL app.db
CREATE TABLE schema_migration(version INTEGER PRIMARY KEY, name TEXT NOT NULL, checksum TEXT NOT NULL, applied_at INTEGER NOT NULL, app_version TEXT NOT NULL);
CREATE TABLE project(id TEXT PRIMARY KEY, name TEXT NOT NULL, root_path TEXT NOT NULL, root_key TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK(status IN('draft','creating','active','missing','trashed','removing')),
  trust TEXT NOT NULL DEFAULT 'untrusted' CHECK(trust IN('untrusted','trusted')),
  profile TEXT NOT NULL DEFAULT 'PARANOID' CHECK(profile IN('PARANOID','BALANCED','PERMISSIVE')), -- espelha ADR-002
  parent_project_id TEXT REFERENCES project(id), dirty INTEGER NOT NULL DEFAULT 0, draft_json TEXT,
  created_at INTEGER NOT NULL, last_opened_at INTEGER, trashed_at INTEGER);
CREATE TABLE setting(key TEXT PRIMARY KEY, value_json TEXT NOT NULL CHECK(json_valid(value_json)), updated_at INTEGER NOT NULL);
CREATE TABLE credential_ref(id TEXT PRIMARY KEY, provider TEXT NOT NULL, label TEXT NOT NULL,
  fingerprint TEXT NOT NULL, created_at INTEGER NOT NULL, rotated_at INTEGER, revoked_at INTEGER); -- valor só no cofre M17
CREATE TABLE usage_daily(day TEXT, provider TEXT, model TEXT, tokens_in INTEGER, tokens_out INTEGER,
  cost_micro_usd INTEGER, calls INTEGER, errors INTEGER, PRIMARY KEY(day,provider,model));

-- POR PROJETO state.db
CREATE TABLE schema_migration(...igual...);
CREATE TABLE project_meta(id INTEGER PRIMARY KEY CHECK(id=1), project_id TEXT NOT NULL, format INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE task(id TEXT PRIMARY KEY, parent_task_id TEXT REFERENCES task(id), restore_of_task_id TEXT REFERENCES task(id),
  kind TEXT NOT NULL CHECK(kind IN('chat','plan','build','review','restore','maintenance')), title TEXT, prompt TEXT,  -- redigidos
  status TEXT NOT NULL CHECK(status IN('queued','running','awaiting_approval','paused','succeeded','failed','canceled','interrupted','restoring')),
  queue_pos INTEGER, runtime_ref TEXT, runtime_session_ref TEXT, error_code TEXT,
  tokens_in INTEGER, tokens_out INTEGER, cost_micro_usd INTEGER,            -- S19
  created_at INTEGER NOT NULL, started_at INTEGER, ended_at INTEGER);
CREATE INDEX task_status ON task(status, queue_pos); CREATE INDEX task_created ON task(created_at DESC);
CREATE VIRTUAL TABLE task_fts USING fts5(title, prompt, content='task', content_rowid='rowid'); -- F-CHT-06; gatilhos de sincronia
CREATE TABLE conversation_turn(id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES task(id), seq INTEGER NOT NULL,
  role TEXT NOT NULL CHECK(role IN('user','assistant','tool','system')),
  origin TEXT NOT NULL DEFAULT 'argon' CHECK(origin IN('argon','runtime_mirror')),   -- quem é a fonte: ADR-003
  parts_json TEXT NOT NULL CHECK(json_valid(parts_json)), tokens INTEGER, created_at INTEGER NOT NULL, UNIQUE(task_id,seq));
CREATE TABLE tool_call(id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES task(id), turn_id TEXT REFERENCES conversation_turn(id),
  seq INTEGER NOT NULL, tool TEXT NOT NULL, risk_class TEXT NOT NULL, args_json TEXT NOT NULL, args_hash TEXT NOT NULL, idem_key TEXT,
  status TEXT NOT NULL CHECK(status IN('requested','approved','denied','running','committed','failed','aborted','interrupted')),
  reversibility TEXT NOT NULL CHECK(reversibility IN('readonly','full','partial','none')),
  profile TEXT, approval_json TEXT, result_json TEXT, result_blob TEXT, error_code TEXT, op_id TEXT,
  started_at INTEGER, ended_at INTEGER, UNIQUE(task_id,seq));
CREATE INDEX tool_call_op ON tool_call(op_id);
CREATE TABLE journal(seq INTEGER PRIMARY KEY AUTOINCREMENT, op_id TEXT NOT NULL, tool_call_id TEXT,
  phase TEXT NOT NULL CHECK(phase IN('INTENT','COMMITTED','ABORTED','ROLLED_BACK','CONFLICT','RECONCILE_SUMMARY')),
  payload_json TEXT NOT NULL CHECK(json_valid(payload_json)), chain TEXT NOT NULL, ts INTEGER NOT NULL);
CREATE INDEX journal_op ON journal(op_id, seq);
CREATE TRIGGER journal_nu BEFORE UPDATE ON journal BEGIN SELECT RAISE(ABORT,'journal append-only'); END;
CREATE TRIGGER journal_nd BEFORE DELETE ON journal BEGIN SELECT RAISE(ABORT,'journal append-only'); END;
CREATE TABLE checkpoint(id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES task(id), tool_call_id TEXT REFERENCES tool_call(id),
  op_id TEXT NOT NULL UNIQUE, seq_in_task INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN('step','pre_restore','exec_source')),
  status TEXT NOT NULL CHECK(status IN('pending','committed','aborted','conflict','expired','unavailable')),
  coverage TEXT NOT NULL DEFAULT 'full' CHECK(coverage IN('full','partial','metadata_only')), created_at INTEGER NOT NULL);
CREATE INDEX checkpoint_task ON checkpoint(task_id, seq_in_task);
CREATE TABLE checkpoint_entry(id INTEGER PRIMARY KEY, checkpoint_id TEXT NOT NULL REFERENCES checkpoint(id), ord INTEGER NOT NULL,
  path TEXT NOT NULL, path_key TEXT NOT NULL,
  action TEXT NOT NULL CHECK(action IN('modify','create','delete','rename_from','rename_to','dir_create','dir_delete','dir_move','exec_observed')),
  hash_alg TEXT NOT NULL DEFAULT 'sha256' CHECK(hash_alg IN('sha256','hmac-sha256')),
  before_kind TEXT CHECK(before_kind IN('absent','file','dir','symlink')), before_hash TEXT, before_size INTEGER, before_attrs TEXT, before_link TEXT,
  after_kind  TEXT CHECK(after_kind  IN('absent','file','dir','symlink')), after_hash  TEXT, after_size  INTEGER, after_attrs  TEXT, after_link  TEXT,
  drift INTEGER NOT NULL DEFAULT 0,             -- 1 = o "antes" capturado já diferia do "depois" da operação anterior (edição externa no meio da tarefa)
  UNIQUE(checkpoint_id, ord));
CREATE INDEX entry_path ON checkpoint_entry(path_key); CREATE INDEX entry_before ON checkpoint_entry(before_hash);
CREATE TABLE blob(hash TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN('content','log','attachment')), codec TEXT NOT NULL DEFAULT 'raw' CHECK(codec IN('raw','aes256gcm')),
  size INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE exec_record(tool_call_id TEXT PRIMARY KEY REFERENCES tool_call(id), kind TEXT NOT NULL CHECK(kind IN('script','action','install','service')),
  command TEXT NOT NULL, cwd TEXT NOT NULL, env_keys TEXT, pid INTEGER, pid_started_at INTEGER, exit_code INTEGER, signal TEXT,
  stdout_blob TEXT, stderr_blob TEXT, changed_paths_json TEXT, started_at INTEGER, ended_at INTEGER);   -- ADR-004 reusa kind='service'
CREATE TABLE attachment(id TEXT PRIMARY KEY, task_id TEXT REFERENCES task(id), turn_id TEXT REFERENCES conversation_turn(id), name TEXT NOT NULL,
  mime TEXT, size INTEGER NOT NULL, blob_hash TEXT NOT NULL REFERENCES blob(hash), source TEXT NOT NULL CHECK(source IN('user','tool','preview')), created_at INTEGER NOT NULL);
CREATE TABLE version(id TEXT PRIMARY KEY, label TEXT NOT NULL, created_by TEXT NOT NULL CHECK(created_by IN('auto','user','import')),
  task_id TEXT REFERENCES task(id), checkpoint_id TEXT REFERENCES checkpoint(id), pinned INTEGER NOT NULL DEFAULT 0,
  git_commit TEXT, snapshot INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL);       -- marca ponto da linha do tempo; F-SYS-04, F-GIT-07
-- F5
CREATE TABLE version_entry(version_id TEXT NOT NULL REFERENCES version(id), path TEXT NOT NULL, blob_hash TEXT NOT NULL, size INTEGER, attrs TEXT, PRIMARY KEY(version_id,path)); -- S09
CREATE TABLE goal(id TEXT PRIMARY KEY, objective TEXT NOT NULL, scope_json TEXT, requirements_json TEXT, phase TEXT, budget_json TEXT, state TEXT NOT NULL, next_action TEXT, created_at INTEGER NOT NULL);
CREATE TABLE goal_item(id TEXT PRIMARY KEY, goal_id TEXT NOT NULL REFERENCES goal(id), kind TEXT, status TEXT NOT NULL, phase TEXT, attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT);
CREATE TABLE goal_checkpoint(id TEXT PRIMARY KEY, goal_id TEXT NOT NULL REFERENCES goal(id), item_id TEXT REFERENCES goal_item(id), status TEXT NOT NULL, evidence_json TEXT, created_at INTEGER NOT NULL);
CREATE TABLE goal_decision(id TEXT PRIMARY KEY, goal_id TEXT REFERENCES goal(id), question TEXT NOT NULL, options_json TEXT, chosen TEXT, rationale TEXT, reversible INTEGER, at INTEGER NOT NULL);
CREATE TABLE goal_blocked(id TEXT PRIMARY KEY, goal_id TEXT REFERENCES goal(id), resource TEXT NOT NULL, reason TEXT NOT NULL, alternatives_json TEXT, since INTEGER NOT NULL);
```
- **D3.1** Desvio declarado do Goal Master §7: a tabela `checkpoint` do PRODUCT_GOAL chama-se `goal_checkpoint`, porque `checkpoint` é o checkpoint de arquivo (M33); as outras quatro recebem prefixo `goal_`. Colunas e semântica são as do §7. O orquestrador registra a renomeação em `DECISIONS.md`.
- **D3.2** `journal` é só de anexar (gatilhos acima). Estado de uma operação = última linha por `op_id`. `chain = SHA-256(chain_anterior ‖ op_id ‖ phase ‖ payload canônico)` detecta corrupção e edição acidental; **não** protege contra quem tem escrita no arquivo e recalcula a cadeia.
- **D3.3** Migração: **só para frente**, arquivos numerados `NNNN_nome.sql` embutidos no app, cada um em uma transação, registrados em `schema_migration` com checksum (e espelhados em `PRAGMA user_version`). Antes de migrar um banco com dados: `VACUUM INTO backup/pre-v<N>-<ts>.db` (guarda os 3 últimos). Checksum divergente de migração já aplicada, ou versão do banco maior que a do app, recusa abrir para escrita (`SCHEMA_TOO_NEW`). Não há migração "para baixo"; voltar versão = restaurar o backup. Regra expandir/contrair: remoção de coluna só em release posterior à que parou de usá-la. `app.db` migra na partida; `state.db` migra ao abrir o projeto. Quem adicionar tabela (F5, F7, F8, F9, F11) cria o próximo número; CI falha com número duplicado.

### D4. Checkpoint e blob store
- **D4.1** Hash: **SHA-256** (`node:crypto`, sem dependência), lido em fluxo (blocos de 1 MiB). O hash que vale é o dos bytes **efetivamente copiados** para o blob, não de uma segunda leitura.
- **D4.2** Layout: `blobs/sha256/<2 hex>/<2 hex>/<64 hex>`. Escrita: `blobs/tmp/<op_id>.<n>` → `fsync` → `rename` ao nome final; se o final existe, descarta o temporário (dedup). Blob é imutável; **nunca hardlink nem reflink** (edição in-place do usuário corromperia o blob). Cada leitura para restaurar rehasheia o blob; divergência = `BLOB_CORRUPT` e a entrada vira `unavailable`.
- **D4.3** Limites (padrões, configuráveis; sujeitos a aprovação do proprietário em D-novo antes de F2): 64 MiB por arquivo, 256 MiB por operação, 5000 entradas por operação de diretório, cota de 2 GiB por projeto. Acima do limite o broker devolve `CHECKPOINT_TOO_LARGE` e só prossegue com aprovação explícita "sem desfazer" (`coverage='metadata_only'`, `reversibility='none'`). Binário é tratado como bytes opacos pelo mesmo caminho. Espaço livre no volume do `dataRoot` abaixo de max(1 GiB, 2× a operação) bloqueia mutação com `DISK_LOW`.
- **D4.4** Granularidade: **um checkpoint por chamada de ferramenta que muda algo** (`kind='step'`), com uma `checkpoint_entry` por caminho afetado, agrupado pela `task_id`. A unidade que o usuário vê é a **tarefa**; "restaurar a um ponto" aceita qualquer passo. Não há foto da árvore inteira por tarefa (custo); o desfazer compõe os passos. Versão fixada (`pinned`, F5) cria `version_entry` com blobs de todo o conjunto-fonte e deixa de depender da cadeia.
- **D4.5** O que se captura **antes** de cada mutação, por caminho: existência e tipo (`absent|file|dir|symlink`); para arquivo, conteúdo (blob), tamanho e atributos (somente-leitura/oculto no Windows; bits de modo em POSIX); para symlink, o alvo (não se segue); para diretório, a enumeração (cada filho vira entrada). Arquivo inexistente é `before_kind='absent'` e o inverso é apagar. Renomeação = `rename_from` + `rename_to` (o destino sobrescrito, se existia, também é capturado). Renomear diretório = uma entrada `dir_move` sem verificar conteúdo (é só nome; edições feitas depois têm entradas próprias e são desfeitas antes, na ordem inversa). Deleção de diretório captura recursivamente e apaga de baixo para cima. **Não preservados** (declarados na UI): mtime/ctime (restaurar mtime antigo engana caches de build), ACL, dono, fluxos NTFS alternativos, hardlinks.
- **D4.6** Captura estável: se `size`/`mtime` mudam durante a cópia, repete até 3 vezes, depois falha com `BEFORE_UNSTABLE`. Cache de hash por `(caminho, size, mtime_ns)`; arquivo com mtime a menos de 2 s do "agora" é sempre rehasheado.
- **D4.7** Desfazer tarefa e restaurar multiarquivo são a mesma operação, `restore(intervalo de passos)`, e **são uma tarefa** (`kind='restore'`, entra na fila, aparece no histórico):
  1. **Plano (sem tocar no disco):** por caminho, `alvo` = "antes" da primeira entrada do intervalo; `esperado` = "depois" da última. Compara com o disco: `LIMPO` (atual = esperado), `JA_FEITO` (atual = alvo), `CONFLITO` (qualquer outro), `BLOB_AUSENTE`.
  2. **Conflito nunca é resolvido sozinho.** Opções por caminho: manter o atual, restaurar mesmo assim, ou salvar o atual ao lado (`nome.argon-conflito-<ts>.ext`) e restaurar. Caller sem humano (goal engine) usa só "manter e relatar". Não existe last-write-wins.
  3. **Execução:** cada caminho passa pelo protocolo de escrita D5, antes de tudo com um checkpoint `pre_restore` do estado atual. Por isso o desfazer tem desfazer (refazer = restaurar o `pre_restore`), e uma queda no meio deixa operações já confirmadas como estão; o plano refeito marca-as `JA_FEITO` (retomável e idempotente).
  4. Entrada com `drift=1` (usuário editou no meio da tarefa) é sempre `CONFLITO` no desfazer da tarefa inteira; o "antes" capturado preserva a edição do usuário.
- **D4.8** Git é independente: checkpoints não usam git; `version.git_commit` só referencia. Ferramentas git de F6 que mudam arquivos são operações de execução (D6) até o contrato de F6 declarar os caminhos afetados.

### D5. Journal, escrita atômica e reconciliação
**D5.1 Protocolo de escrita** (`write_file` modify/create; delete e rename seguem o mesmo esqueleto; operação multi-arquivo repete W5–W8 por entrada e usa um só INTENT/COMMIT):
```
W1 jail resolve o caminho (M23.openSafe); toma o lease de escrita do projeto (D8)
W2 conteúdo novo em memória (≤ 64 MiB); calcula after_hash
W3 captura "antes": copia para blobs/tmp, fsync, rename p/ blob final (cifra se sensível, D7.4)      [blob órfão é inofensivo]
W4 TXN-A: tool_call=running; checkpoint(pending)+entries; journal INTENT{entries, tmp_names, kinds}; COMMIT (fsync WAL)
W5 só agora cria o temporário no MESMO diretório do alvo: ".argon-tmp-<op_id>-<n>" (flag wx); copia atributos; escreve tudo; fsync(fd); fecha
W6 CAS: alvo ainda é o "antes"? (stat igual ao capturado, senão rehash). Se não: ABORT com EXTERNAL_MODIFICATION; nada é sobrescrito
W7 rename(tmp → alvo) com retry; em POSIX, fsync do diretório pai
W8 (delete: unlink com retry; rename: rename com retry; dir_*: mkdir/rmdir)
W9 TXN-B: journal COMMITTED; checkpoint=committed; tool_call=committed+result; COMMIT (fsync)  → só depois o resultado vai ao runtime/UI
```
- **D5.2** Regras testáveis: (a) nenhum arquivo `.argon-tmp-*` existe antes do INTENT durável; (b) nenhum byte do projeto muda antes do INTENT durável; (c) se o INTENT não puder ser gravado (disco cheio, banco travado) nada é tocado (falha fechada); (d) o resultado só chega ao modelo após o COMMIT durável; (e) nunca há fallback para escrita no lugar (truncar e escrever).
- **D5.3** Windows, antivírus e handles: `EPERM`/`EBUSY`/`EACCES` no rename ou unlink → retry com espera 10, 20, 40, 80, 160, 320, 640 ms (+ jitter até 25%), ~1,3 s no total; esgotado = `TARGET_LOCKED` e a operação vira ABORTED com limpeza do temporário. Arquivo em `delete pending` conta como ausente. Caminho acima de 259 caracteres usa o prefixo `\\?\` via M23. Nomes `.argon-tmp-*` são ignorados por qualquer watcher do ARGON. A semântica real de `fs.rename` sobre alvo aberto por outro processo é **medida no spike**, não assumida.
- **D5.4** Durabilidade declarada: `kill -9`/`TerminateProcess` é coberto (a memória do SO sobrevive ao processo). Queda de energia: o banco é durável (WAL + `FULL`) e o temporário tem `fsync`; no Windows a durabilidade do `rename` sem `fsync` de diretório é "melhor esforço", por isso a reconciliação decide por **hash do disco**, não por fé na fase do journal. Queda de energia fica `NOT_TESTED` (ver spike).
- **D5.5** Janela residual do CAS: entre W6 e W7 uma edição externa pode ser perdida sem rastro (o Node não oferece `ReplaceFile`/compare-and-swap). Janela alvo < 1 ms. O spike mede com escritor adversarial; se a taxa for > 0 em 10 000 tentativas, decide-se por `ReplaceFileW` nativo (Plano C, em aberto A2).
- **D5.6** Estados de uma operação: `INTENT` (sem terminal) → `COMMITTED` | `ABORTED` (nada aplicado, ou aplicado e desfeito) | `ROLLED_BACK` (reconciliação desfez) | `CONFLICT` (reconciliação não pôde desfazer sem sobrescrever algo desconhecido). Cada operação aplicada e não confirmada é **desfeita para o "antes"**: invariante "o disco = o que o journal confirmou". Não há roll-forward (o conteúdo novo não é guardado como blob; só o hash).
- **D5.7 Reconciliação na partida** (por projeto, sob `state.lock`; `project.dirty=1` é gravado antes do primeiro INTENT de cada sessão e limpo no fechamento limpo; projetos sujos reconciliam antes de a UI abri-los, os demais ao abrir):
  - **A.** Lock: processo vivo e do mesmo app → recusa (`STATE_BUSY`); morto → toma o lock, marca sessão suja. **B.** Abre o banco (o SQLite recupera o WAL sozinho); `PRAGMA quick_check`; falha → `RECOVERY_REQUIRED`: oferece o último `backup/` e **não** inicia tarefas. **C.** Migra (com backup). **D.** Confere a cadeia do journal nas últimas 1000 linhas; quebra = aviso e mutação só com confirmação do usuário.
  - **E. Operações abertas** = `op_id` sem linha terminal, da mais nova para a mais antiga. Por entrada, compara o disco com `antes`/`depois` e age (idempotente: confere o hash antes de cada ação):

| Disco (caminho da entrada) | Temporário | Ação | Entrada |
|---|---|---|---|
| igual ao "antes" (ou ausente se `absent`) | qualquer | apaga o temporário | nada a desfazer |
| igual ao "depois", diferente do "antes" | qualquer | restaura o "antes" pelo protocolo W5–W7 (do blob; se `absent`, apaga) | desfeita |
| igual a nenhum dos dois | qualquer | **não toca**; apaga só o temporário próprio | `CONFLICT` (edição externa ou corrupção) |
| precisa restaurar e o blob falta ou não confere | qualquer | não toca | `CONFLICT`, motivo `BLOB_MISSING`/`BLOB_CORRUPT` |
| delete: ausente | — | recria do blob (diretórios antes, arquivos depois) | desfeita |
| rename: `de` ausente e `para` = conteúdo movido | — | move de volta; recria o que o destino sobrescrevera | desfeita |

    Resultado da operação: todas `nada a desfazer` → `ABORTED`; alguma desfeita e nenhuma conflito → `ROLLED_BACK`; qualquer conflito → `CONFLICT` (o que pôde ser desfeito foi). A linha terminal é gravada **depois** do reparo em disco, na mesma transação que marca `checkpoint` (`aborted`/`conflict`) e `tool_call=interrupted`. Queda durante a reconciliação repete a partir de E sem efeito colateral.
  - **F. Temporários:** varre só os diretórios das operações listadas no INTENT e apaga `.argon-tmp-<op_id>-*` (pela regra D5.2(a) todo temporário está contabilizado) e `blobs/tmp/*` anteriores à sessão.
  - **G. Processos e projeto:** `exec_record` sem `ended_at` e `pid` vivo com a mesma hora de início → `killTree` (M24, ADR-002); `project.status` em `creating`/`removing` é concluído ou desfeito (D2.7).
  - **H. Tarefas:** `running`/`restoring` → `interrupted` (o supervisor, ADR-003, decide retomar); `queued` e `awaiting_approval` permanecem. **I.** Confere existência e tamanho dos blobs dos últimos 20 checkpoints; ausente → `unavailable`. **J.** Grava `RECONCILE_SUMMARY` (o que foi desfeito, conflitos, processos mortos) e emite o relatório à UI: o usuário **vê** o que a queda causou. **K.** Checkpoint do WAL, solta o lock de reconciliação.

### D6. Execução (`project_action`, `project_script`, `install`, serviços)
- **D6.1** Execução **não é reversível** e o produto não finge que é. Toda chamada recebe `reversibility='partial'` ou `'none'` e `risk_class` de ADR-002; a UI mostra um selo "Irreversível: efeitos fora dos arquivos-fonte não são desfeitos" antes da aprovação e na linha do tempo.
- **D6.2** Antes de executar: checkpoint `kind='exec_source'` do **conjunto-fonte** (arquivos do projeto que não casam com a lista de ignorados: `node_modules`, `.git`, `dist`, `build`, `.next`, `.venv`, caches; teto 20 000 arquivos / 256 MiB, com cache de hash). Estourou o teto: `coverage='partial'` e o aviso diz quais pastas ficaram de fora. Sem captura possível, a execução exige aprovação "sem desfazer".
- **D6.3** Depois: compara o conjunto-fonte; cada arquivo que mudou vira entrada `exec_observed` (antes capturado, depois = hash atual) e a lista vai a `exec_record.changed_paths_json`. Desfazer a tarefa restaura esses arquivos pelo mesmo plano de conflitos (D4.7). Não são desfeitos, e a UI diz: `node_modules` e saídas de build (`install` restaura `package.json`/lockfile, não a árvore instalada: a UI manda reinstalar), rede, bancos externos, processos, arquivos fora do projeto, variáveis de ambiente.
- **D6.4** Queda durante execução: reconciliação mata o processo (D5.7.G), marca `interrupted` e **não** reverte sozinha (não há como saber a intenção); oferece "restaurar arquivos-fonte ao estado anterior" via o plano de conflitos. `stdout`/`stderr` vão a blobs `kind='log'` já redigidos.

### D7. Retenção, GC, tamanho, exportação e segredo
- **D7.1** Retenção padrão (a confirmar pelo proprietário): checkpoints de uma tarefa expiram 30 dias após o fim **ou** quando a tarefa passa das 200 mais novas **ou** quando a cota estoura (mais antigas primeiro); nunca expiram as 5 tarefas mais novas, as de `pinned`, as com estado aberto. Expirado = `checkpoint.status='expired'`, as linhas ficam como auditoria e a UI diz "não desfazível". Blobs `kind='log'`: 14 dias. Conversa e `tool_call`: até remover o projeto. Projeto na lixeira ou `missing`: 30 dias.
- **D7.2** GC por marca-e-varre, em tarefa `maintenance` sob o lease, com o app ocioso: marca = hashes referenciados por entradas não expiradas, `version_entry`, `attachment`, `exec_record`, `tool_call.result_blob`; varre blobs fora da marca com mais de 24 h (proteção a captura em andamento). Ordem: apaga a linha de `blob` na transação, depois o arquivo; arquivo sem linha é limpo na varredura seguinte.
- **D7.3** Tamanho (estimativa, o spike mede e registra): tarefa típica de 10–30 arquivos de ~8 KB ⇒ ~0,3 MB de blobs; 200 tarefas ⇒ dezenas de MB; primeiro `exec_source` ≈ tamanho do conjunto-fonte (dezenas de MB) e dedup depois; `state.db` com 10 000 chamadas ≈ dezenas de MB. A UI mostra o espaço por projeto e permite limpar.
- **D7.4** Segredo — três camadas. (1) **Redação central** (`M17.redact`, ADR-002) em tudo que vai a texto persistido: `args_json`, `result_json`, `parts_json`, `prompt`, `payload_json`, mensagens de erro, `stdout`/`stderr`, exportação, log. Detecta valores exatos do cofre (e variantes base64, URL, JSON), 8+ formatos (chaves AWS, GitHub, OpenAI, Anthropic, Google, Stripe, JWT, PEM, Slack, cabeçalho Bearer) e pares `CHAVE=VALOR` de nomes `*KEY|SECRET|TOKEN|PASSWORD`; substitui por `[REDACTED:<tipo>:<fp8>]`. (2) **Conteúdo de arquivo não é redigido** (o restaurar byte a byte exige bytes exatos), então o blob de arquivo **sensível** é **cifrado**: sensível = caminho em lista (`.env*`, `*.pem`, `*.key`, `id_*`, `*.pfx`, `.npmrc`, `credentials*.json`, configurável) **ou** o detector acusa nos primeiros 1 MiB. Cifra AES-256-GCM, nonce aleatório de 96 bits, chave de dados por projeto embrulhada pelo cofre (DPAPI/Keychain), endereço `blobs/enc/<HMAC-SHA256(chave, texto)>` e `hash_alg='hmac-sha256'` (o SHA-256 simples de um segredo curto se adivinha offline). (3) **Nenhuma credencial entra nas tabelas**: só `credential_ref` com fingerprint (HMAC truncado). Limite declarado: segredo em arquivo comum que o detector não reconhece fica em claro no blob, igual está em claro no disco do usuário.
- **D7.5** Exportação do log de ferramentas: RPC `state.exportToolLog({task?, de?, ate?, formato:'ndjson'|'json'})`; o main grava no caminho escolhido pelo usuário (diálogo de salvar). Cada linha: tarefa, chamada, fases do journal, caminhos e hashes (**sem conteúdo de arquivo**), reversibilidade, aprovação. A redação roda de novo na saída (defesa em profundidade); o arquivo traz `schema`, `app_version`, `chain` final e seu SHA-256 é mostrado ao usuário. Streaming, sem teto de memória.

### D8. Concorrência
- **D8.1** **Um escritor por projeto.** Lease de escrita = mutex em processo (FIFO) + `state.lock` (D2.8). Toda mutação de arquivo e toda transação de journal exige o lease; ele é por chamada de ferramenta, não por tarefa.
- **D8.2** No máximo **uma tarefa com capacidade de mutação** (`build`, `restore`, `maintenance`) em `running` por projeto. As demais ficam `queued` em ordem FIFO persistente (`queue_pos`, F-CHT-03; sobrevive a reinício). `chat`/`plan`/`review` rodam em paralelo (o dispatcher já nega mutação nesses modos, ADR-001/002). `restore` com tarefa de mutação ativa recusa com `STATE_BUSY` ("cancelar e desfazer" é ação composta explícita).
- **D8.3** Duas tarefas de construção "ao mesmo tempo" no mesmo projeto são **proibidas**. Agentes paralelos (F11) usam worktrees: cada um é um projeto filho (`parent_project_id`) com raiz, `state.db` e lease próprios; a junção é de F6/F11, fora deste ADR.
- **D8.4** Edição externa durante a tarefa: detectada no CAS (W6) e na captura (`drift=1`). O app não bloqueia o usuário de editar.
- **D8.5** Códigos de erro que este ADR cria para o envelope do ADR-001: `STATE_BUSY`, `EXTERNAL_MODIFICATION`, `TARGET_LOCKED`, `CHECKPOINT_TOO_LARGE`, `DISK_LOW`, `BEFORE_UNSTABLE`, `BLOB_MISSING`, `BLOB_CORRUPT`, `CONFLICT_PENDING`, `SCHEMA_TOO_NEW`, `RECOVERY_REQUIRED`.

## Alternativas consideradas

| Alternativa | Motivo da rejeição |
|---|---|
| Store JSON (como o Nexus) | Sem transação nem consulta; é a dívida registrada em 03 §4. Meio-escrita corrompe tudo. |
| Estado em `global.*` (Open Lovable) | Mistura projetos (C1) e morre com o processo. |
| `node:sqlite` como primário | API ainda marcada em evolução e sem `pragma`/`backup`/`transaction` prontos; a versão embutida no Electron 45 não foi verificada. Fica como plano B atrás do `StateDriver`. |
| `sql.js` (WASM) | Banco em memória, persistência por exportação: não sobrevive a `kill -9` com durabilidade. |
| Um banco global para tudo | Contradiz L5/T12; GC e remoção de projeto viram varredura; um banco corrompido leva todos os projetos. |
| Estado na pasta do projeto (`.argon/`) | Copia/zipa/commita/deploya histórico e blobs; exige exceção no jail; "copiar projeto" duplica `project_id`. |
| Journal em arquivo NDJSON separado | Duas fontes de verdade, sem atomicidade com `checkpoint`/`tool_call`; reimplementa `fsync` e recuperação que o WAL já entrega. (Um espelho NDJSON só para reconstrução, S32, fica para F5.) |
| Git/shadow repo como checkpoint | Git só chega em F6 e é processo GPL; ruim com binário grande; trava de índice; não cobre arquivo ignorado nem não rastreado. |
| Cópia completa do projeto por operação/tarefa | Custo O(projeto) por chamada; sem dedup. |
| Snapshot do SO (VSS, ReFS clone) | Exige admin ou FS específico; não portável. |
| Roll-forward na reconciliação | Exigiria guardar o conteúdo novo (dobra o espaço) e deixaria o disco adiante do que o modelo viu. |
| Hardlink do blob ao arquivo | Edição in-place do usuário corromperia o blob. |
| BLAKE3 | Dependência nativa por ganho que não é o gargalo (o `fsync` é). |

## Consequências

- Todo `COMMIT` custa um `fsync`; mutação ganha ~2 `fsync` de banco + 1 do temporário. Com `better-sqlite3` síncrono isso **bloqueia o event loop**: precisa ficar fora da thread da UI (ADR-001) ou ser medido e aceito.
- Dois níveis de banco exigem o reconciliador de projeto (D2.7). Backups e migrações são por projeto.
- O desfazer é honesto, não universal: execução, `node_modules` e efeitos externos ficam de fora e isso aparece na UI. Expirado = perdido (declarado).
- Janela de CAS residual (D5.5) e mtime/ACL não preservados são limites assumidos.
- Migração só para frente: voltar de versão do app exige restaurar backup; um app mais antigo recusa banco novo.
- Cifra de blobs sensíveis acopla este ADR ao cofre (ADR-002); sem `safeStorage` funcional não há persistência de arquivo sensível (falha fechada, `reversibility='none'` com aprovação).
- Ganho: um modelo só (journal + checkpoint + tarefa na mesma transação), `kill -9` testável de forma binária, desfazer com refazer de graça, exportação auditável.

## Requisitos e ameaças cobertos

Requisitos: F-AGT-01, F-AGT-04, F-AGT-02 (cursor de replay sobre `journal.seq`/`conversation_turn`), F-CHT-01, F-CHT-02, F-CHT-03, F-CHT-06, F-CHT-07, F-PRJ-04, F-PRJ-05, F-PRJ-07 (`trust`), F-SYS-01..04, F-GIT-07 (marcador), S09, S10, S19, S23, S27, S32 (parcial; F5). Módulos: M07, M33, M45, M08, M42. Gates: G2 (kill sem corrupção, restore byte a byte, cancelar sem corromper), G3 (F5: 5 tarefas revertidas, kill sem corrupção, goal retomado).
Ameaças: T4 (rename atômico + CAS), T6 (processo órfão morto na partida), T11 (redação e cifra), T12 (banco e blobs por projeto), T20 (nenhum segredo no banco), T24 (checkpoint + irreversibilidade declarada), T7 (auditoria de argumentos).

## O que o spike F0.4 precisa provar

Pasta `spikes/f04-journal/` (fora do produto), repetível por semente. Evidência em `docs/goal/evidence/F0.4.json` e log bruto em `docs/goal/checkpoints/F0.4/`. Ambiente: Windows 11, NTFS local, Defender em tempo real ligado, `better-sqlite3` carregado no **main do Electron 45.x** (G-D1) e repetido com `node:sqlite` (plano B).

**Peças.** (1) gerador determinístico de corpus por semente: 1–20 arquivos por tarefa; tamanhos 0 B, 1 B, 4 KiB, 1 MiB, 64 MiB (1 por ponto); texto UTF-8 com/sem BOM, CRLF, binário aleatório; nomes com Unicode NFC/NFD, mudança de caixa, caminho > 260 caracteres; arquivos `.env` com 8 segredos-canário; (2) filho que executa o cenário usando o protótipo real de M07/M33 com `ARGON_FAULT=<ponto>[:n]`: no ponto o filho dá `process.kill(process.pid,'SIGKILL')` (no Windows é `TerminateProcess`); (3) pai que lê o canal de ACK, reinicia o filho em modo "abrir + reconciliar" e roda o oráculo; (4) modelo de referência independente (mapa caminho→bytes em memória) aplicando as operações na ordem.

**Pontos de injeção (cada um ≥ 50 repetições):**
`FP01` meio da cópia do blob "antes" · `FP02` blob completo, antes do rename · `FP03` blob final, antes do INTENT · `FP04` dentro da TXN-A, antes do COMMIT · `FP05` logo após o COMMIT do INTENT · `FP06` temporário criado vazio · `FP07` meio da escrita do temporário · `FP08` temporário completo, antes do `fsync` · `FP09` após `fsync`, antes do CAS · `FP10` após o CAS, antes do rename · `FP11` logo após o rename, antes da TXN-B · `FP12` dentro da TXN-B, antes do COMMIT · `FP13` após a TXN-B, antes do ACK · `FP14` entre o arquivo k e k+1 de operação multiarquivo (k sorteado) · `FP15` delete: após captura, antes do unlink · `FP16` delete: após unlink, antes da TXN-B · `FP17` rename: entre `de` e `para` · `FP18` deleção de diretório no meio da árvore · `FP20` reconciliação: após restaurar a 1ª entrada, antes da linha terminal · `FP21` reconciliação: antes da varredura de temporários · `FP22` reconciliação: durante `quick_check` · `FP30` restore: entre dois caminhos · `FP31` restore: antes do `pre_restore` confirmar · `FP40` GC: após apagar a linha de `blob`, antes do unlink · `FP41` GC: meio da varredura · `FP50` migração: meio da transação · `FP51` migração: após o backup, antes de migrar · `FP60` exec: processo filho registrado, app morto (órfão deve morrer na reconciliação; depende do ADR-002).
**Faltas sem kill:** ENOSPC injetado em W3, W4 e W5; `EPERM` injetado no rename N=1, 3 e 9 vezes (9 > retry ⇒ `TARGET_LOCKED`); processo "trancador" que abre o alvo em loop (simula AV/indexador). **Kill externo** em instante aleatório (0–400 ms) ≥ 500 vezes. **Escritor externo adversarial** no alvo durante a tarefa (≥ 10 000 tentativas) e entre a tarefa e o desfazer (≥ 100 cenários).

**Asserções (por execução, depois de matar, reabrir e reconciliar):**
- **A1** `PRAGMA integrity_check` = `ok` e `foreign_key_check` vazio, sem intervenção manual.
- **A2** Durabilidade: todo `op_id` com ACK recebido pelo pai está em `COMMITTED`. **A3** Atomicidade: a árvore do disco (conjunto de caminhos + SHA-256 de cada arquivo + flag somente-leitura) é **idêntica byte a byte** ao modelo aplicado só às operações `COMMITTED` (pode incluir operações logo após o último ACK, nada além); zero `.argon-tmp-*`, zero arquivo/dir estranho.
- **A4** Nenhum `op_id` sem linha terminal; cadeia do journal confere. **A5** Segunda reconciliação não altera nada (hash da árvore igual, zero linhas novas além do resumo).
- **A6** Desfazer todas as tarefas em ordem inversa devolve a árvore ao SHA-256 inicial; `refazer` (restaurar o `pre_restore`) devolve ao estado final.
- **A7** Todo blob referenciado existe e rehasheia; após GC não sobra blob órfão.
- **A8** Varredura de `state.db`, `-wal`, `app.db`, journal, blobs não cifrados, exportação e logs: **0** ocorrências dos canários (e variantes) fora dos arquivos de projeto originais.
- **A9** Escritor externo: nenhuma edição externa é sobrescrita sem resolução (apply termina com `EXTERNAL_MODIFICATION`; desfazer marca `CONFLITO`); perdas dentro da janela W6–W7 são **contadas e reportadas** (D5.5).
- **A10** Falhas injetadas (ENOSPC, EPERM) terminam em erro tipado e A1–A5 valem.

**Critério binário de PASS:** todas as execuções satisfazem A1–A8 e A10, e A9 sem sobrescrita silenciosa. **Uma única violação reprova o spike** (sem tolerância estatística), salva a semente e reabre a correção do protocolo. Mínimo: 28 pontos × 50 = 1 400 execuções com kill de ponto + 500 com kill aleatório + 200 de desfazer com conflito + o lote de faltas, tudo com `better-sqlite3` sob Electron; repetição de 10 por ponto com `node:sqlite`; os 10 000 do escritor adversarial.
**Medições (registrar, não reprovam):** p50/p95/p99 de COMMIT e de operação completa (arquivo de 100 KiB, SSD); bloqueio do event loop por COMMIT (meta provisória p99 < 50 ms); semântica de `fs.rename` sobre alvo aberto com e sem `FILE_SHARE_DELETE`; tamanho em disco de 200 tarefas sintéticas; disponibilidade de FTS5 e da versão do SQLite nos dois drivers.
**Fica `NOT_TESTED` e declarado:** queda de energia/`fsync` mentiroso; NTFS ≠ local (ReFS, exFAT, rede, OneDrive); antivírus que não seja o Defender; macOS e Linux (até G4).

## Em aberto / riscos

| # | Pergunta ou risco | Dono | Prazo |
|---|---|---|---|
| A1 | Binário do `better-sqlite3` para o ABI do Electron 45 (gate G-D1) e plano B `node:sqlite` | executor do spike F0.4 | fim da F0.4 (antes de G1) |
| A2 | Janela CAS W6–W7 e necessidade de `ReplaceFileW` nativo | arquiteto de dados | relatório do F0.4 |
| A3 | `safeStorage`/DPAPI embrulhando a chave de dados do projeto; API `wrapKey/unwrapKey/redact/listSecrets` | arquiteto do ADR-002 | revisão da F0.1 |
| A4 | Padrões de limites e retenção (D4.3, D7.1) | proprietário (decisão D-novo) | antes de abrir a F2 |
| A5 | Espelho NDJSON e reconstrução do workspace (S32) | arquiteto de dados | especificação no início da F5 |
| A6 | Contrato das ferramentas git (F6): caminhos afetados declarados | arquiteto de F6 / M35 | antes de abrir a F6 |
| A7 | Queda de energia no Windows (VM com reset forçado) | executor, F0.5 (depende de B-01) | G1, ou declarado `NOT_TESTED` |
| A8 | Tamanho real por tarefa e cota padrão | executor da F2 | G2 |
| R1 | `better-sqlite3` síncrono no processo errado trava a UI | arquiteto do ADR-001 | revisão da F0.1 |
| R2 | Segredo em arquivo comum não detectado fica em claro no blob | proprietário aceita ou amplia a lista | G1 |

## Reversibilidade

Média-alta nos detalhes, baixa na topologia. Trocar o binding: barato (atrás de `StateDriver`, mesmo arquivo SQLite). Trocar o algoritmo de hash: o layout carrega o nome (`blobs/sha256/`); um novo algoritmo convive lado a lado e `hash_alg` já é coluna. Mudar formato do journal ou do blob: `project_meta.format` e migração para frente. Mudar a topologia (um banco por projeto, estado fora da pasta) depois de dados reais: cara (exige migrar bancos e reescrever o reconciliador), por isso o spike F0.4 e a revisão independente vêm antes de qualquer código de produto. Este ADR só vira ACEITO depois do PASS do spike e da revisão independente.
