# ADR-001 — Processos, RPC tipado, eventos e contrato de ferramentas do broker

Status: PROPOSTO (aguarda revisão independente) · Data 2026-12-10 · Autor: arquiteto (Claude Opus)

Dono dos contratos referenciados pelos ADR-002 (isolamento), ADR-003 (runtime), ADR-004 (preview) e
ADR-005 (estado/journal): nomes de processos, envelope RPC, capability, taxonomia de eventos,
`ToolDef`/`ToolResult`.

## Contexto

- Não repetir o Open Lovable (`docs/handoff/04` §5): rota HTTP sem autenticação que executa comando (B1),
  texto do modelo virando comando (B2), escrita sem jail (B3), estado global (C1). Nem o Nexus: um preload
  com 93 membros, sem contrato versionado, em que um XSS no renderer alcança tudo (`03` §7 item 6).
- Moldura do orquestrador: main fino; renderer sandboxed; preload gerado do contrato; broker fora do
  renderer; dev servers em processo próprio; preview sem preload e sem IPC; um canal RPC com zod e
  capability por método; agente sem fs/shell; modos no dispatcher; broker sem rede; fail-closed.
- Em aberto (`09-10` §2, C1/C2/C5): processos, transporte, capability, erro, cancelamento, versão,
  preload, agrupamento dos 173 canais, eventos e replay, `ToolDef`/`ToolResult`, modo × ferramenta,
  catálogo, MCP/skills. Revalidação: Electron 45.7.0 (plano: 44); TypeScript 7.0.2; better-sqlite3 no
  ABI 45 NÃO verificado.

## Decisão

### D1. Mapa de processos

| Processo | Tipo | Instâncias | Hospeda (módulos) | Rede | fs |
|---|---|---|---|---|---|
| `main` | Electron main | 1 | M01, gateway RPC (M06 em tempo de execução), M17 cofre (`safeStorage`/DPAPI só existe no main), M16 (F6), lado-view de M27 e M30, M43 (F12) | só OAuth (M16) e update (M43) | só `userData` do app |
| `renderer:shell` | renderer Chromium | 1 por janela | M03, M04, M31, M32 (UI) | nenhuma (CSP `connect-src 'none'`) | nenhum |
| `renderer:secret` | renderer Chromium | sob demanda | janela isolada de entrada de segredo (sem devtools) | nenhuma | nenhum |
| `core` | `utilityProcess` | 1 global | M07, M08, M09, M22, M23 (lib), M26, M29, M33, M34, M42, M45, M20, M21, M50 | **nenhuma** | projetos (via M23) e banco |
| `agent-host` | `utilityProcess` | 1 global | M10, M11–M15, M18; endpoint MCP por execução (ADR-003) | provedores de modelo | **nenhum** (D2) |
| `runner:<projectId>` | `utilityProcess` | 1 por projeto com processo vivo | M24 (`run/killTree`), M28, lado-processo de M27; processos de CLI delegado (ADR-003) | a do filho, sob M25/perfil (ADR-002) | o do filho, sob perfil |
| `preview:<projectId>` | `WebContentsView` | 1 por projeto exibido | página do projeto | a do projeto (ADR-004) | nenhum |
| `integrations-host` | `utilityProcess` | 1 global, **F6+** | M36, M37, M38, M39 (partes remotas) | só hosts do provedor (allowlist) | nenhum |

Regras:
1. `main` não abre SQLite, não executa ferramenta, não fala com provedor de modelo. Ele cria janelas e
   views, guarda o cofre, valida e roteia RPC, e reinicia processos filhos que caírem.
2. Todo processo filho de escopo de projeto (dev server, instalação, git, CLI delegado) nasce no
   `runner` daquele projeto. Nenhum outro processo chama `child_process`.
3. `agent-host` e `runner` sobem sob demanda (após a primeira pintura; ao abrir projeto): startup ≤ 3,0 s p95.
4. Queda de `agent-host`/`runner`: `main` reinicia (1 s, 2 s, 4 s; desiste na 4ª em 60 s e emite
   `security.blocked`); tarefas em voo viram `interrupted` (ADR-003 D7).
5. MCP externo (M19) e voz (M49), ambos F9, terão processo próprio; desenho adiado (Em aberto).
6. Processo filho é sempre criado por `sandbox.run` (ADR-002 D10), chamado só pelo broker e pelo
   supervisor de preview, e executado no `runner`.

### D2. O agente não tem mãos, por construção e por SO

`agent-host` sobe com o modelo de permissões do Node (`execArgv: ['--permission',
'--allow-fs-read=<recursos do app>']`; sem fs-write, child-process, worker nem addons) e, na partida,
reporta ao `main` uma autoverificação (`process.permission.has('fs.write')` e `has('child')` falsos).
Falhou → **nenhum runtime inicia** e a UI mostra `ISOLATION_UNAVAILABLE` (fail-closed). `dependency-cruiser`
proíbe em `agent-host` e `packages/runtime-*` importar escrita de `node:fs`, `node:child_process`,
`node:worker_threads` e `packages/sandbox/*`.

`core` não abre socket: `fetch`, `node:net`, `node:http(s)`, `node:dgram`, `node:tls` e `undici` são
proibidos por lint e o boot remove `globalThis.fetch`/`WebSocket`. Efeito de rede de ferramenta
(`write_external`, F6+) é executado pelo `integrations-host` depois da porta do broker (D10).

### D3. Versão de Electron e stack base

- **Electron 45.x**, fixado no lockfile em 45.7.0 (ou no último patch 45 do dia de abertura da F1,
  registrado em `DECISIONS.md` pelo construtor da F1.1). Motivo: o Electron mantém só os três majors mais
  recentes; começar em 44 encurta a janela de correções sem ganho algum. Revalidar na F0: better-sqlite3
  no ABI 45 dentro de `utilityProcess` (F0.4); `--permission` em `utilityProcess` (F0.5); versões de Node e
  Chromium embutidas (`process.versions`); `WebContentsView` + partição (F0.2).
- Fuses: `RunAsNode`, `EnableNodeOptionsEnvironmentVariable` e `EnableNodeCliInspectArguments` off;
  `OnlyLoadAppFromAsar`, `EnableEmbeddedAsarIntegrityValidation` e `EnableCookieEncryption` on.
- **TypeScript 7.0.x** só como verificador (`tsc --noEmit`); nenhuma ferramenta usa a API do compilador
  (o preload sai do registro zod, D7). Se o lint tipado não suportar TS 7 na F1.1, roda sem regras tipadas
  e o construtor registra a lacuna em `BLOCKERS.md`.
- Renderer **React 19 + Vite** (major corrente na F1, fixado). Main, preload e utilityProcesses:
  **esbuild** direto (`tools/build`), um bundle ESM por processo. Contrato **zod 4** (`z.toJSONSchema`
  para os runtimes, ADR-003). **pnpm workspaces**; Vitest (unidade/contrato) e Playwright `_electron` (E2E).

### D4. Transporte

1. Cada janela recebe **uma `MessagePort`** criada por `MessageChannelMain` e entregue ao preload com
   `webContents.postMessage('argon:port', null, [port])` ao terminar de carregar. O preload guarda a
   porta no seu closure e **nunca** a expõe ao mundo principal.
2. O `main` **não registra nenhum** `ipcMain.handle`/`ipcMain.on` (teste: `ipcMain.eventNames()` vazio).
   A `WebContentsView` do preview, sem preload e sem porta, não tem canal algum até o `main`.
3. A identidade do chamador é a porta: o `main` sabe a que janela (e papel) entregou cada uma. Não há
   `senderFrame` a falsificar; subframes não têm preload (`nodeIntegrationInSubFrames: false`).
4. Portas entre processos (`main`↔`core`/`agent-host`/`runner`, `agent-host`↔`core` para ferramentas,
   `runner`↔`agent-host` para stdio do CLI) são criadas pelo `main`, só apresentador; mesmo envelope (D5).
5. Limite de mensagem: 4 MiB no gateway (configurável por método); acima disso, `chunk`s.

### D5. Envelope

```ts
// packages/shared/src/rpc/envelope.ts — especificação
export const Meta = z.object({ traceId: z.string(), projectId: z.string().optional(),
  deadlineMs: z.number().int().positive().max(600_000).optional() });
const H = { v: z.literal(1), id: z.string().uuid() };
export const Req    = z.object({ ...H, kind: z.literal('req'),
  method: z.string().regex(/^[a-z]+(\.[a-z_]+)+$/), params: z.unknown(), meta: Meta });
export const Cancel = z.object({ ...H, kind: z.literal('cancel'), reason: z.enum(['user','deadline','shutdown']) });
export const Chunk  = z.object({ ...H, kind: z.literal('chunk'), seq: z.number().int().nonnegative(), data: z.unknown() });
export const Res    = z.discriminatedUnion('ok', [
  z.object({ ...H, kind: z.literal('res'), ok: z.literal(true), result: z.unknown() }),
  z.object({ ...H, kind: z.literal('res'), ok: z.literal(false), error: ArgonError }) ]);
export const ArgonError = z.object({
  code: ErrorCode,                          // estável, UPPER_SNAKE, nunca reaproveitado
  messageKey: z.string(), params: z.record(z.string(), z.union([z.string(), z.number()])).default({}),  // i18n (UI §7)
  detail: z.string().max(4000).optional(),  // técnico, já redigido (M17.redact)
  retryable: z.boolean(), auditId: z.string().optional() });
export const ErrorCode = z.enum(['VALIDATION_FAILED','UNKNOWN_METHOD','CAPABILITY_DENIED',
  'PROJECT_SCOPE_MISMATCH','VERSION_MISMATCH','CANCELLED','DEADLINE_EXCEEDED','APPROVAL_REQUIRED',
  'APPROVAL_DENIED','MODE_FORBIDDEN','ISOLATION_UNAVAILABLE','NOT_FOUND','CONFLICT','BUDGET_EXCEEDED',
  'PROCESS_UNAVAILABLE','INTERNAL' /* ∪ códigos dos ADR-002, ADR-003 e ADR-005 */]);
```

Cancelamento ponta a ponta: a função gerada aceita `{ signal?: AbortSignal, onChunk?, deadlineMs? }`;
`abort` vira `Cancel`; o gateway repassa ao processo dono; o handler recebe um `AbortSignal` e
**sempre** termina com `Res` (`CANCELLED` ou resultado parcial declarado). Prazo vencido no gateway
gera `Cancel{reason:'deadline'}` e `DEADLINE_EXCEEDED`. Erro sem código no enum falha o teste de contrato.

### D6. Método e capability

```ts
// packages/shared/src/rpc/define.ts — especificação
defineMethod({
  name: 'project.create', input: ProjectCreateIn, output: ProjectRef,
  chunk: undefined,                    // schema de chunk se for streaming
  capability: 'project.write',         // exatamente uma
  scope: 'app' | 'project',            // 'project' exige meta.projectId vinculado à janela
  owner: 'main' | 'core' | 'agent-host' | 'runner',
  cancellable: true, idempotent: false,
});
```

- **Capability** = permissão nomeada `domínio.ação` (`project.read/write`, `task.run/control`,
  `approval.decide`, `settings.write`, `vault.put/lease`, `preview.control`, `events.read`,
  `tool.invoke`…), concedida a **principais**: papéis de janela (`shell`, `secret`) e processos
  (`core`, `agent-host`, `runner`). `ROLE_GRANTS` é estática, vive no contrato e muda só por PR; não há
  concessão em tempo de execução.
- Escopo: o `main` guarda o vínculo janela → projeto; `scope:'project'` com outro `projectId` →
  `PROJECT_SCOPE_MISMATCH` (L5/T12).
- Verificação: **no gateway do `main`, antes de rotear**, para toda mensagem de qualquer porta, na ordem
  envelope → método existe → capability do principal → escopo → `input.parse` → roteia. Negado = `Res`
  de erro, nunca silêncio.
- Fronteiras: `secret` só tem `vault.put` (para um `credentialRef` pré-vinculado); `agent-host` tem
  `tool.invoke`, `vault.lease` (só refs do runtime ativo) e `runtime.cli_spawn` (ADR-003 D5), e nada mais;
  `admin.*` não existe no cliente.
- Não confundir: capability RPC (aqui) ≠ permissão de ferramenta (modo × `ToolDef` × aprovação, D10)
  ≠ perfil de isolamento (ADR-002).
- Agrupamento: um arquivo por domínio em `packages/shared/src/methods/<domínio>.ts` (`project`,
  `task`, `agent`, `approval`, `checkpoint`, `preview`, `settings`, `vault`, `runtime`, `events`, `git`,
  `backend`, `skills`, `voice`…). Os 93 membros / 173 nomes do Nexus viram métodos só quando a fase que
  os implementa abre; nenhum método "para paridade" sem handler e teste.
- Versão: hash do registro (`CONTRACT_HASH`) embutido no preload e no `main`; o preload envia
  `hello{hash}`; divergência = `VERSION_MISMATCH`. Mudança incompatível cria nome novo e remove o antigo.

### D7. Preload gerado

`tools/gen/preload.ts` importa o registro (zod em tempo de execução) e emite
`apps/desktop/src/preload/generated/<papel>.ts` só com os métodos daquele papel, mais o `.d.ts` de
`window.argon`. XSS na janela `shell` não enxerga métodos de `secret`. O preload não valida (autoridade é o
gateway). Gerados são versionados; o CI regera e falha com `git diff --exit-code`; método sem capability
ou sem `owner` derruba a geração.

### D8. Janelas e preview

`BrowserWindow`: `sandbox`, `contextIsolation`, `webSecurity` ligados; `nodeIntegration` desligado;
navegação e `window.open` negados; permissões negadas; renderer servido por `argon://app/`
(`protocol.handle`); CSP `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none';
img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'`
(relaxada só no build de desenvolvimento, para o HMR). Preview (ADR-004): sem preload, sem porta,
partição própria; o que ele gera entra no barramento pelo `main`/`runner` como `preview.*`/`diag.*`.

### D9. Eventos main → renderer

```ts
export const Evt = z.object({ v: z.literal(1), kind: z.literal('event'), topic: Topic,
  stream: z.string() /* 'app' | 'project:<id>' */, seq: z.number().int().positive() /* monotônico por stream */,
  at: z.string().datetime(), durable: z.boolean(), payload: z.unknown() });   // packages/shared/src/events
```

Taxonomia (cada tópico tem schema de payload no registro):

| Durável (origem → gravado pelo `core`) | Efêmero |
|---|---|
| `project.created/opened/closed/removed/trust_changed`; `task.queued/started/paused/completed/failed/cancelled/interrupted` | `agent.text.delta`, `agent.reasoning.delta` (agent-host) |
| `agent.message.completed/usage/error`; `runtime.status/auth_required/fallback` (agent-host) | `tool.call.progress`, `fs.changed` (core/runner) |
| `tool.call.started/completed` (com `auditId`); `approval.requested/resolved`; `checkpoint.created/restored` | `preview.log` (runner) |
| `preview.state`, `diag.reported` (runner/main; payloads do ADR-004); `security.blocked` | `events.gap` (controle, main) |

- **Durável** = gravado pelo `core` **na mesma transação** da mudança de estado que descreve
  (outbox; tabela do ADR-005, por banco: `app.db` para o stream `app`, `state.db` do projeto para
  `project:<id>`). Estado e evento não divergem nem após `kill -9`.
- **Efêmero** = só em memória: buffer circular por stream (2.000 eventos ou 4 MiB) no `core`, mesma `seq`.
- Assinatura: `events.subscribe({ stream, afterSeq })` (capability `events.read`, escopo de projeto).
- Replay: o renderer pede um **snapshot** (`task.get`, `project.get`, com o `seq` em que foi tirado) e
  assina a partir dele. Fora do buffer, duráveis vêm do banco e efêmeros perdidos geram
  `events.gap{from,to}` → novo snapshot (o texto parcial da mensagem está no snapshot da tarefa).
- Contrapressão: deltas agregados a cada 33 ms; fila por janela até 1.000 mensagens ou 4 MiB; ao
  estourar, descartam-se só efêmeros e envia-se `events.gap`. Durável nunca é descartado.
- Versão: mudança aditiva no payload mantém o tópico; incompatível cria `<tópico>.v2`.

### D10. Contrato do broker: `ToolDef` / `ToolResult` (dono deste ADR)

```ts
// packages/shared/src/tools/def.ts — especificação
export type Effect = 'read' | 'write_local' | 'execute' | 'write_external' | 'irreversible';
export type Mode = 'chat' | 'plan' | 'build' | 'review';
export interface ToolDef<I, O> {
  name: `${string}.${string}`;  version: number;  source: 'builtin' | `mcp:${string}` | `skill:${string}`;
  description: string;                       // texto próprio (clean room)
  input: z.ZodType<I>;  output: z.ZodType<O>;
  effect: Effect;  modes: Mode[];
  approval: 'never' | 'policy' | 'always';   // M26 decide quando 'policy'
  checkpoint: 'before' | 'none';             // obrigatório 'before' se effect ∉ {read}
  minProfile: ProfileId;                     // ADR-002 (PARANOID | BALANCED | PERMISSIVE)
  requiresTrust: boolean;                    // F-PRJ-07
  timeoutMs: number;  maxOutputBytes: number;
  idempotent: boolean;  concurrency: 'exclusive_project' | 'shared';
  dryRun: boolean;                           // mostra o efeito (diff, SQL, argv) sem aplicar
  toModel(out: O): ModelContent;             // conteúdo devolvido ao modelo, marcado como dado
}
export type ToolResult<O> =
  | { ok: true;  callId: string; tool: string; output: O; effects: Effects; truncated: boolean;
      redactions: number; auditId: string; durationMs: number }
  | { ok: false; callId: string; tool: string; error: { code: ToolErrorCode; message: string;
      retryable: boolean }; partialEffects?: Effects; auditId: string };
export interface Effects { checkpointId?: string;
  files: { path: string; op: 'create' | 'modify' | 'delete' | 'move'; beforeHash?: string; afterHash?: string }[];
  processes: { runId: string; argv: string[]; exitCode?: number }[] }
// ToolErrorCode = TOOL_UNKNOWN | VALIDATION_FAILED | MODE_FORBIDDEN | TRUST_REQUIRED | APPROVAL_REQUIRED
//   | APPROVAL_DENIED | NOT_FOUND | CONFLICT | TIMEOUT | CANCELLED | EXEC_FAILED | OUTPUT_TOO_LARGE | INTERNAL
//   | códigos de bloqueio e de caminho do ADR-002 (BLOCKED_PROFILE, BLOCKED_BACKEND_UNAVAILABLE, PATH_*)
//   | códigos de estado do ADR-005 (STATE_BUSY, EXTERNAL_MODIFICATION, …). Registro único: packages/shared/src/errors.
```

Invariantes (teste de registro): `effect !== 'read'` ⇒ `checkpoint === 'before'` e `modes` = `build`;
`execute` ⇒ `approval !== 'never'`; `irreversible` ⇒ `approval === 'always'` e `dryRun`;
`write_external` ⇒ executa no `integrations-host`; nome único.

Pipeline do dispatcher (no `core`), nesta ordem: (1) `ToolDef` existe, senão `TOOL_UNKNOWN`;
(2) `input.parse`; (3) **modo lido do registro da tarefa no banco**, nunca do pedido do agente nem do
prompt → `MODE_FORBIDDEN`; (4) confiança do projeto e `isolation.check(minProfile)` (ADR-002) →
`TRUST_REQUIRED`/`BLOCKED_*` (fail-closed); (5) aprovação M26: `approval.requested` e suspensão; recusa
→ `APPROVAL_DENIED`; sem canal humano → `APPROVAL_REQUIRED`; (6) checkpoint (ADR-005); (7) intenção no
journal; (8) execução: fs só por handle do M23, processo só por `sandbox.run` no `runner`, rede só no
`integrations-host`; (9) commit do journal + auditoria + `tool.call.completed` na mesma transação.

Matriz modo × efeito (MV-1): `chat`, `plan` e `review` = só `read` (o plano fica no registro da tarefa,
não no projeto); `build` = todos. Execução em `review` (rodar testes): Em aberto. A lista entregue ao
runtime já vem filtrada pelo modo (ADR-003) e o passo 3 verifica de novo.

Auditoria por chamada (append-only, tabela do ADR-005): `auditId`, `taskId`, `turnId`, `callId`,
`projectId`, `runtimeId`, `tool@version`, `mode`, hash e cópia redigida da entrada, decisão de cada
porta com motivo, `approvalId`, `checkpointId`, `effects`, resultado, início/fim e `prevHash` (cadeia
SHA-256 contra adulteração). Tudo passa por `M17.redact` antes de gravar.

Catálogo do MV-1 (14; o resto entra por fase, contado por script, sem meta "~60/~70"): `fs.read`,
`fs.list`, `fs.write`, `fs.edit` (patch com hash esperado), `fs.move`, `fs.delete`, `search.glob`,
`search.grep` (literal ou motor linear; nunca `RegExp` do modelo, H5), `exec.script` (script do
`package.json`, argv literal, `policy`), `exec.install` (`--ignore-scripts`, `always`, T5),
`preview.status`, `preview.restart`, `diag.recent`, `checkpoint.list`. MCP externo e skills (F9) entram
como `ToolDef` com `source: mcp:<id>`/`skill:<id>`, `effect` padrão `write_external`, `approval: always`
salvo allowlist do manifesto, pelo mesmo pipeline. CLI delegado: ADR-003 D5.

### D11. Estrutura do monorepo

```
apps/desktop/src/main/{lifecycle,gateway,windows,vault,auth,preview-view,updater}   M01 M06* M17 M16 M27v M43
apps/desktop/src/preload/{index.ts,generated/}                                       M02
apps/desktop/src/renderer/{app,editor,terminal}                                      M03 M31 M32
apps/desktop/src/core/{state,projects,settings,broker,approval,checkpoints,history,
                       diagnostics,telemetry,goal,skills,memory,attachments}         M07 M08 M09 M22 M26 M33 M34 M29 M42 M45 M20 M21 M50
apps/desktop/src/agent-host/{supervisor,orchestration,mcp-endpoint}                  M10 M18
apps/desktop/src/runner/{process,preview,probe}                                      M24h M27p M28
apps/desktop/src/integrations-host/ (F6+)                                            M36 M37 M38 M39
apps/admin/                                                                          M05
packages/shared/src/{rpc,methods,events,tools,runtime,errors}                        M06 (contratos dos ADR-001/003)
packages/ui  packages/sandbox/path  packages/sandbox/process  packages/netpolicy      M04 M23 M24 M25
packages/runtime-{anthropic,openai,openai-compat,cli}  packages/catalog              M11 M12 M14 M13 M15
tools/{build,gen,benchmark}  test/{security,e2e,contract}  build/  docs/              M41 M48 M44 M46
```

`test/e2e` (Playwright `_electron`) é infraestrutura de F1/F2 (capacidade 11 do MV-1, achado M7);
`test/contract`: registro, `ipcMain` vazio, 100% dos métodos negados sem concessão (T13), invariantes.

## Alternativas consideradas

| Alternativa | Por que foi rejeitada |
|---|---|
| Broker, supervisor e estado no `main` (desenho do Nexus) | `main` gordo: um travamento de ferramenta ou de SDK congela janelas; um bug de parser de provedor roda com o privilégio máximo; contradiz a moldura |
| Supervisor e broker no mesmo `utilityProcess` | SDK de provedor e parser de saída do modelo dividiriam processo com o detentor do fs; sem fronteira de SO entre "cérebro" e "mãos" |
| Um `agent-host` por projeto | mais RAM (meta ≤ 600 MB) sem ganho de segurança: o `agent-host` não tem fs nem estado persistente; reversível (D1 é interface) |
| `ipcRenderer.invoke` + `webContents.send` | dois mecanismos; `ipcMain` com handlers que qualquer webContents (inclusive o preview) alcançaria |
| Servidor HTTP/WebSocket local para o renderer | reproduz o B1 do Open Lovable |
| tRPC/electron-trpc; electron-vite | camadas a mais sobre o mesmo modelo; não dão capability por principal; esbuild basta fora do renderer |
| Electron 44 | igual ao Nexus, com janela de suporte menor; nenhuma dependência exige 44 |
| Eventos só efêmeros / todos duráveis | o primeiro viola F-SYS-02; o segundo grava cada delta no SQLite sem valor (o snapshot cobre) |

## Consequências

Boas: um ponto de autorização testável por varredura; preview sem canal por construção; XSS limitado
ao papel da janela; agente sem escrita nem execução mesmo com SDK comprometido (se F0.5 confirmar D2);
estado e evento coerentes após queda; ferramentas com invariantes verificáveis e auditoria encadeada.

Ruins: 4 a 5 processos no MV-1 (RAM, supervisão); dois saltos renderer → main → core (latência medida
na F0.7); toda faixa escreve em `packages/shared/src/methods` (um arquivo por domínio); a matriz de
módulos e `gerar-arquitetura.py` precisam trocar os diretórios de M07, M08, M09, M20, M21, M22, M26,
M29, M33, M34, M42, M45, M50 (`src/main/...` → `src/core/...`) e de M10/M18 (→ `src/agent-host/...`).

## Requisitos e ameaças cobertos

F-AGT-02, F-AGT-03 (forma), F-AGT-04, F-CHT-02, F-CHT-04, F-CHT-05, F-SET-02, F-SYS-02 (contrato
antecipado, achado M11), F-PRV-05 (`diag.*`), F-PRJ-07, S19, S03/S29 (porta `isolation.check`).
Ameaças: T1–T4, T5, T7, T11, T12, T13, T14, T16, T17, T23, T24. Módulos (interfaces): M01, M02, M03,
M06, M10, M17, M22, M26, M27, M33.

## O que os spikes da F0 precisam provar para esta decisão se manter

- **F0.2 preview:** na página da `WebContentsView`, `window.argon`, `require` e `process` indefinidos;
  `postMessage` ao topo sem efeito; `ipcMain.eventNames()` vazio; `preview.state` chega pelo barramento.
- **F0.3 jail:** os 30 payloads rodando **dentro de um `utilityProcess` no Electron 45**, 0 escape.
- **F0.4 checkpoint + journal:** better-sqlite3 carrega no `core` (ABI 45); 20 `kill -9` do `core` no
  meio de escrita → 0 corrupção e 0 divergência entre estado e eventos duráveis após replay.
- **F0.5 isolamento:** no `agent-host` com `--permission`, `fs.writeFileSync` e `child_process.spawn`
  lançam `ERR_ACCESS_DENIED` e a autoverificação reporta corretamente; fuses ativas no pacote. Se
  falhar, este ADR volta ao arquiteto antes de abrir a F1 (D2 precisa de outro mecanismo).
- **F0.7 benchmark (5 medições, mediana e p95):** RPC 1 KiB renderer→main→core→renderer ≤ 10 ms p95;
  200 deltas/s com latência ≤ 50 ms p95; replay de 2.000 eventos ≤ 300 ms; RAM em repouso de
  main+shell+core+agent-host+1 runner ≤ 450 MB (metas provisórias; folga para os 600 MB do G5).

## Em aberto / riscos

| Item | Dono | Prazo |
|---|---|---|
| `mcp-host` e `voice-host` (processo, ciclo de vida, manifesto de capability) | arquiteto | antes de abrir F9 |
| Execução em modo `review` (rodar testes) | arquiteto | desenho do M40, antes de F10 |
| Patch exato do Electron 45 e lint tipado com TS 7 | construtor da F1.1 | primeiro dia da F1 |
| Base de código (fork × repositório novo, D-16 × `04` §8) | proprietário | antes da F1 |
| Atualizar matriz de módulos/gerador para os diretórios de D11 e mover M13/M14 mínimos para F2 (ADR-003) | orquestrador | antes da F1 |
| Tabela de eventos duráveis (outbox) por banco, com `seq` por stream; hoje o ADR-005 só prevê cursor sobre `journal.seq`/`conversation_turn` | autor do ADR-005 | revisão da F0.1 |

Riscos: `--permission` pode não valer em `utilityProcess` (F0.5); RAM acima da meta; latência de dois
saltos; "um arquivo por domínio" falhar em faixas paralelas.

## Reversibilidade

Média. Envelope, capability e `ToolDef` são contratos com teste; trocar o transporte é local ao gateway e
ao gerador. Juntar `core` e `agent-host` depois é barato; separá-los depois seria caro, por isso nascem
separados. Electron 45 → 46 segue o ciclo normal. Mudar a semântica do evento durável após a F2 é caro.
