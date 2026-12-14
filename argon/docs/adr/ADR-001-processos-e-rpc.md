# ADR-001 — Processos, RPC tipado, capability, transporte de eventos e contrato de ferramentas

Status: **ACEITO v2** · Data 2026-12-10 ·
v1: arquiteto (Claude Opus) · v2 conciliada: arquiteto-chefe (Claude Opus)

Comum e **não redefinido aqui** (ver ADR-000): mapa de processos e donos (§1), erros (§2), escrita
atômica (§3), outbox, envelope `Evt`, cursor e resultado sintético (§4), `exec_record` (§5.1), política
de aprovação e `risk_class` (§6), spikes (§7), ameaças (§10). Este ADR é dono de: envelope RPC,
`defineMethod`, capability e escopo, preload gerado, transporte, entrega/contrapressão de eventos,
`ToolDef`/`ToolResult` e o pipeline do dispatcher.

## Contexto

- Base real: fork em `e50c9b3` (D-20, D-23). Hoje o transporte é HTTP do Next (48 rotas em `app/api`)
  atrás de `middleware.ts` + `lib/security/operator-access.ts`; o portão deixa passar qualquer processo
  local em dev sem senha (N2) e `run-command` executa `sh -c` (N1) — `docs/handoff/05` §3. O fluxo novo
  (`/projects`, `v1/runs/**`) já tem zod, fila durável com lease, aprovação por digest e um worker
  separado do processo web (`workers/agent-worker.ts`, supervisionado por `scripts/studio-supervisor.mjs`).
- Moldura do orquestrador: `main` fino; renderer sandboxed; preload gerado do contrato; broker fora do
  renderer; preview sem preload e sem IPC; um canal RPC com zod e capability por método; agente sem
  fs/shell; fail-closed.
- Revisões: Codex B1–B3, obs. MessagePort; DeepSeek O4, O6, O16 (`CONCILIACAO.md`).

## Decisão

### D1. Processos

O mapa e os donos estão em ADR-000 §1. Migração da base para cada processo:

| Da base | Para | Relação |
|---|---|---|
| `app/api/projects`, `app/api/v1/**`, `provider-settings`, `integrations`, `ai-models` | handlers RPC no `core` (dados) ou `agent-host` (teste de modelo), com os **mesmos schemas zod** | ADAPTA (transporte); os handlers HTTP são reescritos |
| `middleware.ts`, `lib/security/{operator-access,internal-fetch}.ts`, rotas `health`/`ready` | removidos na etapa 4 (`docs/handoff/05` §7.5) | SUBSTITUI: servidor HTTP local como caminho de execução é alcançável por qualquer processo local (N2) |
| `workers/agent-worker.ts` + `scripts/{start-studio,studio-supervisor}.mjs` | `agent-host` supervisionado pelo `main` | SUBSTITUI o par de processos filhos com polling por `utilityProcess` com RPC; a lógica de laço REUSA `lib/runs/worker.ts` |
| `lib/runs/queue.ts`, `lib/approvals/*`, `lib/projects/store.ts` | `core` | REUSA (com o `append` redirecionado ao outbox, ADR-000 §4) |
| `lib/runs/worker.ts` (`runWorkerOnce`) | `agent-host` | ADAPTA: toda chamada de `RunQueue` vira RPC ao `core` (`run.claim`, `run.heartbeat`, `run.event`, `run.markModelStarted`, `run.recordModelResult`, `run.stage`, `run.fail`), capability só do `agent-host`; `localGuard`/`verifySession` ficam no modo `individual` |
| `lib/runs/live-text.ts` (arquivo por run no diretório de dados) | evento efêmero `agent.text.delta` | SUBSTITUI: ida e volta por disco a cada trecho é desnecessária com `MessagePort` |
| identidade/workspaces (`lib/identity/*`) | fora do desktop; a fila roda sempre no modo `individual` (já suportado pela base) | REUSA a configuração `individual` |

Regras: (1) o `main` não abre SQLite nem executa ferramenta; (2) todo processo filho de projeto nasce no
`runner` daquele projeto, por `sandbox.run` (ADR-002 D10); (3) `agent-host` e `runner` sobem sob
demanda; (4) queda de `core`/`agent-host`/`runner`: o `main` reinicia (1 s, 2 s, 4 s; desiste na 4ª em
60 s e emite `security.blocked{kind:'process'}`); tarefas em voo viram `INTERRUPTED` pela reconciliação
da fila (REUSA `RunQueue.reconcile`, ADR-005 D5); (5) `mcp-host`/`voice-host`: F9 (ADR-000 §9).

### D2. O agente não tem mãos, por construção e por SO — NOVO

`agent-host` sobe com `execArgv: ['--permission', '--allow-fs-read=<recursos do app>']` (sem
fs-write, child-process, worker, addons) e, na partida, reporta ao `main`
`process.permission.has('fs.write')` e `has('child')` falsos. Falhou → nenhum runtime inicia
(`ISOLATION_UNAVAILABLE`, `AGENT_HOST_CONFINEMENT_FAILED`, ADR-000 §2). O modelo de permissões do Node é
**camada adicional**, não fronteira de SO (achado Codex O2): a fronteira é não ter código de fs/shell no
`agent-host` (dependency-cruiser proíbe `node:fs` de escrita, `node:child_process`,
`node:worker_threads` e `packages/sandbox/*` em `agent-host` e `packages/runtime-*`). Prova: F0.5 N9.

`core` não abre socket: lint proíbe `fetch`, `node:net`, `node:http(s)`, `node:dgram`, `node:tls`,
`undici`; o boot remove `globalThis.fetch`/`WebSocket`. Efeito de rede de ferramenta (`write_external`,
F6+) roda no `integrations-host` (F6), depois da porta do dispatcher.

### D3. Versões e build — ADAPTA

- **Electron 45.x** fixado no lockfile (patch definido na F0.8). Fuses: `RunAsNode`,
  `EnableNodeOptionsEnvironmentVariable`, `EnableNodeCliInspectArguments` off; `OnlyLoadAppFromAsar`,
  `EnableEmbeddedAsarIntegrityValidation`, `EnableCookieEncryption` on.
- Banco: `node:sqlite` da base (ADR-005 D1); o gate é carregar no `core` empacotado (F0.4 G-D1).
- Renderer: React 19 (a base já usa 19.1.9) servido por Vite a partir da etapa 4 da migração; até lá o
  renderer de transição pode carregar o build do Next exportado, **sem** servidor Next em execução
  (rotas HTTP não existem no desktop). `main`, preload e `utilityProcess`: esbuild (a base já tem
  `npm run build:worker` com esbuild). zod (a base usa zod; versão fixada na F1). Testes: REUSA
  `node:test` via `tsx` da base e Playwright, com `_electron.launch` no lugar de `webServer`.
- TypeScript: o da base (5.9) na F1; troca de major só com o lint tipado funcionando.

### D4. Transporte — NOVO

1. Cada janela recebe uma `MessagePort` (`MessageChannelMain`) entregue ao preload por
   `webContents.postMessage('argon:port', null, [port])`; o preload guarda a porta no closure.
2. O `main` não registra `ipcMain.handle`/`ipcMain.on` (teste: `ipcMain.eventNames()` vazio).
3. Identidade do chamador = a porta (o `main` sabe a que janela e papel entregou). Subframes sem
   preload. **Ressalva (Codex, obs.):** a porta autentica a janela, não o código dentro dela; XSS na
   `shell` chama o que a `shell` pode — por isso D6 limita concessões por papel e o teste de contrato
   cobre concessão **e** negação de cada método por principal, recarga da janela (porta nova, antiga
   fechada) e navegação negada.
4. Portas entre processos criadas pelo `main`; mesmo envelope.
5. Limite: 4 MiB por mensagem; acima disso, `chunk`s.

### D5. Envelope RPC — NOVO (códigos: ADR-000 §2)

```ts
export const Meta = z.object({ traceId: z.string(), projectId: z.string().optional(),
  deadlineMs: z.number().int().positive().max(600_000).optional() });
const H = { v: z.literal(1), id: z.string().uuid() };
export const Req    = z.object({ ...H, kind: z.literal('req'),
  method: z.string().regex(/^[a-z]+(\.[a-z_]+)+$/), params: z.unknown(), meta: Meta });
export const Cancel = z.object({ ...H, kind: z.literal('cancel'), reason: z.enum(['user','deadline','shutdown']) });
export const Chunk  = z.object({ ...H, kind: z.literal('chunk'), seq: z.number().int().nonnegative(), data: z.unknown() });
export const ArgonError = z.object({ code: ArgonErrorCode /* ADR-000 §2 */,
  messageKey: z.string(), params: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
  detail: z.string().max(4000).optional() /* redigido */, retry: RetryRule /* derivado do registro */,
  auditId: z.string().optional() });
export const Res = z.discriminatedUnion('ok', [
  z.object({ ...H, kind: z.literal('res'), ok: z.literal(true), result: z.unknown() }),
  z.object({ ...H, kind: z.literal('res'), ok: z.literal(false), error: ArgonError }) ]);
```

Cancelamento ponta a ponta: `AbortSignal` → `Cancel` → o `main` repassa ao dono (ADR-000 §1, caminho 3);
o handler sempre termina com `Res` (`CANCELLED` ou parcial declarado). Prazo vencido no gateway →
`Cancel{reason:'deadline'}` + `DEADLINE_EXCEEDED`.

### D6. Método, capability e escopo — NOVO

```ts
defineMethod({ name: 'project.create', input: ProjectCreateIn, output: ProjectRef, chunk: undefined,
  capability: 'project.write', scope: 'app' | 'project', owner: 'main' | 'core' | 'agent-host' | 'runner',
  cancellable: true, idempotent: false });
```

- Capability = permissão nomeada `domínio.ação`, concedida a principais (papéis de janela `shell`,
  `secret`; processos `core`, `agent-host`, `runner`). `ROLE_GRANTS` é estática, no contrato, muda só por
  PR; não há concessão nem revogação em tempo de execução.
- Escopo: `scope:'project'` com `projectId` diferente do vinculado → `PROJECT_SCOPE_MISMATCH` (T12).
- Verificação no gateway do `main`, para toda mensagem, na ordem: envelope → método existe →
  capability do principal → escopo → `input.parse` → roteia. Negado = `Res` de erro.
- Fronteiras: `secret` só `vault.put` (para um `credentialRef` pré-vinculado); `agent-host` só
  `tool.invoke`, `vault.lease` (refs do runtime ativo), `runtime.cli_spawn` e os métodos `run.*` da
  fila (D1); `policy.*` (perfil, confiança, allowlist) só da janela `shell` e sempre com diálogo nativo no
  `main` (ADR-002 D7); `admin.*` não existe no cliente.
- Capability RPC ≠ permissão de ferramenta (D10 + ADR-000 §6) ≠ perfil de isolamento (ADR-002).
- Agrupamento: um arquivo por domínio em `packages/shared/src/methods/<domínio>.ts`. Os schemas zod das
  rotas da base (`app/api/projects/route.ts`, `lib/runs/http.ts`) migram para cá (ADAPTA). Método só
  existe com handler e teste.
- Versão: `CONTRACT_HASH` no preload e no `main`; `hello{hash}`; divergência = `VERSION_MISMATCH`.

### D7. Preload gerado — NOVO

`tools/gen/preload.ts` emite `apps/desktop/src/preload/generated/<papel>.ts` só com os métodos do papel
e o `.d.ts` de `window.argon`. O preload não valida (autoridade é o gateway). Gerados versionados; CI
regera e falha com `git diff --exit-code`.

### D8. Janelas — NOVO

`BrowserWindow`: `sandbox`, `contextIsolation`, `webSecurity`; `nodeIntegration` off; navegação e
`window.open` negados; permissões negadas; renderer por `argon://app/` (`protocol.handle`); CSP
`default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self' data: blob:;
object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'` (relaxada só no build de
desenvolvimento). Preview: ADR-002 D2/L6 e ADR-004.

### D9. Entrega de eventos ao renderer — ADAPTA (`RunQueue.events` + SSE `v1/runs/[id]/events` da base)

O envelope `Evt`, o outbox, a atribuição de `seq`, o snapshot e o cursor são do ADR-000 §4. Aqui:

- Assinatura: `events.subscribe({stream, afterSeq})` (capability `events.read`, escopo de projeto); o
  SSE da base vira stream por `MessagePort`.
- Taxonomia: duráveis = `project.*`, `task.*` (estados da fila), `agent.message.completed/usage/error`,
  `runtime.status/auth_required/fallback`, `tool.call.started/completed`, `approval.requested/resolved`,
  `checkpoint.created/restored`, `preview.state`, `diag.reported`, `security.blocked`, `policy.changed`;
  efêmeros = `agent.text.delta`, `agent.reasoning.delta`, `tool.call.progress`, `fs.changed`,
  `preview.log`; controle = `events.gap`. Cada tópico tem schema de payload no registro.
- Duráveis de origem fora do `core` (`preview.state` do `runner`, `runtime.*` do `agent-host`) são
  enviados ao `core` por RPC e gravados lá; só então são publicados.
- Contrapressão: deltas agregados a cada 33 ms; fila por janela até 1.000 mensagens ou 4 MiB; ao
  estourar, descartam-se efêmeros e envia-se `events.gap`. Durável nunca é descartado.
- Versão: mudança aditiva mantém o tópico; incompatível cria `<tópico>.v2`.

### D10. `ToolDef` / `ToolResult` e o dispatcher — ADAPTA `lib/agent/tools/registry.ts`

A base tem `ToolDefinition{name, effectClass:'read'|'write'|'external', inputSchema, execute}` operando
sobre o snapshot no banco. ARGON amplia o descritor e faz as ferramentas operarem no disco por M23:

```ts
export type Effect = 'read' | 'write_local' | 'execute' | 'write_external' | 'irreversible';
export type Mode = 'chat' | 'plan' | 'build' | 'review';
export interface ToolDef<I, O> {
  name: `${string}.${string}`; version: number; source: 'builtin' | `mcp:${string}` | `skill:${string}`;
  description: string; input: z.ZodType<I>; output: z.ZodType<O>;
  effect: Effect; modes: Mode[];
  approval: 'never' | 'policy' | 'always';   // 'policy' = ADR-000 §6
  checkpoint: 'before' | 'none';  minProfile: Profile;  requiresTrust: boolean;
  timeoutMs: number; maxOutputBytes: number; idempotent: boolean;
  concurrency: 'exclusive_project' | 'shared'; dryRun: boolean;
  toModel(out: O): ModelContent;             // conteúdo devolvido ao modelo, marcado como dado
}
export type ToolResult<O> =
  | { ok: true; callId: string; tool: string; output: O; effects: Effects; truncated: boolean;
      redactions: number; auditId: string; durationMs: number }
  | { ok: false; callId: string; tool: string; error: { code: ToolErrorCode /* ADR-000 §2 */;
      message: string; retryable: boolean }; partialEffects?: Effects; auditId: string }
  | SyntheticToolResult;                     // ADR-000 §4.5, só após reconciliação
export interface Effects { checkpointId?: string;
  files: { path: string; op: 'create'|'modify'|'delete'|'move'; beforeHash?: string; afterHash?: string }[];
  processes: { runId: string; argv: string[]; exitCode?: number }[];   // runId = exec_record.run_id
  diff?: { blobHash: string };  artifacts?: { kind: 'screenshot'|'log'; blobHash: string }[] }
```

Invariantes (teste de registro): `effect !== 'read'` ⇒ `checkpoint==='before'` e `modes` = `['build']`;
`execute` ⇒ `approval !== 'never'`; `irreversible` ⇒ `approval==='always'` e `dryRun`;
`write_external` ⇒ executa no `integrations-host`; nome único.

Pipeline do dispatcher (no `core`): (1) `ToolDef` existe, senão `TOOL_UNKNOWN`; (2) `input.parse`; (3)
modo lido do registro da tarefa no banco (`runs.inputs.mode`), nunca do pedido → `MODE_FORBIDDEN`; (4)
confiança e `sandbox.check(minProfile, op)` (ADR-002 D10) → `TRUST_REQUIRED`/`BLOCKED_PROFILE`/
`ISOLATION_UNAVAILABLE`; (5) aprovação (ADR-000 §6) → `approval.requested` e suspensão (REUSA a pausa
`AWAITING_INPUT` de `ApprovalService.pause`); (6)–(10) escrita pelo protocolo ADR-000 §3 (checkpoint,
INTENT, execução por handle, COMMIT + auditoria + `tool.call.completed` na mesma transação); processo só
por `sandbox.run`; rede só no `integrations-host`.

Matriz modo × efeito: `chat`, `plan`, `review` = só `read`; `build` = todos. Execução em `review`:
pendência (ADR-000 §9). Lista entregue ao runtime já filtrada (ADR-003 D5); o passo 3 verifica de novo.

Auditoria por chamada: a linha de `tool_call` (ADR-005 D3) com entrada redigida e hash, decisões de cada
porta, `approvalId`, `checkpointId`, `effects`, tempos. Cadeia de hash contra adulteração: F5
(ADR-000 §8).

Catálogo do MV-1 (14): `fs.read`, `fs.list`, `fs.write`, `fs.edit` (patch com hash esperado — REUSA
`lib/revisions/patches.ts`), `fs.move`, `fs.delete`, `search.glob`, `search.grep` (literal ou motor
linear; nunca `RegExp` do modelo — H5, que persiste na base em `lib/file-search-executor.ts:89`, não é
reaproveitado), `exec.script`, `exec.install`, `preview.status`, `preview.restart`, `diag.recent`,
`checkpoint.list`. A proposta de arquivos estruturada da base (`<file>`/`<delete>`,
`lib/projects/generation.ts`) entra como produtora de chamadas `fs.write`/`fs.delete` no mesmo pipeline
(ADR-003 D5). MCP externo e skills (F9) entram como `ToolDef` com `source` próprio, `effect` padrão
`write_external` e `approval:'always'`.

### D11. Estrutura no fork — ADAPTA

```
apps/desktop/src/main/{lifecycle,gateway,windows,vault,preview-view,updater}
apps/desktop/src/preload/{index.ts,generated/}
apps/desktop/src/renderer/            ← components/ui/** (REUSA) e components/projects/* (ADAPTA)
apps/desktop/src/core/{rpc-handlers,broker,checkpoints,policy}   ← usa lib/projects, lib/runs, lib/approvals
apps/desktop/src/agent-host/{supervisor,mcp-endpoint}            ← usa lib/runs/worker, lib/ai, lib/projects/generation
apps/desktop/src/runner/{process,preview,probe}
packages/shared/src/{rpc,methods,events,tools,runtime,errors}
packages/native/   (addon M23/M24, embrião = P0 da F0)
lib/**             (base; migra para packages/* conforme cada módulo é adaptado)
```

Barreiras (REUSA a proposta de `docs/handoff/05` §7.4): ESLint `no-restricted-imports` em
`apps/desktop/**` contra `next`, `@/app/**`, `lib/sandbox/providers/**`, `lib/security/operator-access`,
`lib/identity/**` e os 41 contratos sem uso; dependency-cruiser no CI; gate de grep para
`child_process`/`spawn`/`.listen(` fora de `apps/desktop/src/runner/**` e `agent-host/mcp-endpoint`.

## Alternativas consideradas

| Alternativa | Por que foi rejeitada |
|---|---|
| Manter as rotas HTTP do Next como transporte dentro do Electron | N2: alcançável por qualquer processo local; é o B1 com outra cara |
| Broker, supervisor e estado no `main` | travamento de ferramenta ou SDK congela janelas; parser de provedor com privilégio máximo |
| Worker da base como processo Node comum com polling no SQLite | o `agent-host` não pode abrir o banco (sem fs-write); polling soma latência |
| `core` como barramento de todos os eventos | streaming e cancelamento esperariam transações e manutenção (DeepSeek O6) |
| Efêmeros com o mesmo `seq` dos duráveis | dois escritores do mesmo contador em processos diferentes |
| `ipcRenderer.invoke` + `webContents.send` | `ipcMain` com handlers alcançáveis por qualquer webContents |
| tRPC/electron-trpc | camada a mais; não dá capability por principal |

## Consequências

Boas: um ponto de autorização testável; preview sem canal; o laço do agente e a fila da base são
reaproveitados sem o servidor HTTP; o `core` deixa de ser gargalo de latência. Ruins: 4–5 processos;
dois saltos renderer→`main`→`core` (F0.7 S1); a migração da UI do Next para Vite é trabalho de F1/F2;
durante a transição convivem `lib/**` e `apps/desktop/**` com barreira de import.

## Requisitos e ameaças

F-AGT-02, F-AGT-03 (forma), F-AGT-04, F-CHT-02, F-CHT-04, F-CHT-05, F-SET-02, F-SYS-02 (contrato),
F-PRV-05 (`diag.*`), F-PRJ-07, S19, S03/S29 (porta `sandbox.check`). Ameaças: T7 (parcial: D2, D10
`toModel`), T11, T12, T13, T14, T24 — testes e fases em ADR-000 §10. Não cobre T17 nem T23 (corrigido da
v1; ver ADR-000 §10).

## Spikes

F0.2 C6 (preview sem canal), F0.5 N9 (`--permission` no Electron empacotado), F0.7 S1–S6 — definições
em ADR-000 §7. Se N9 falhar, D2 volta ao arquiteto antes da F1.

## Em aberto

Ver ADR-000 §9 (pendências com dono). Riscos: `--permission` inexistente em `utilityProcess` (F0.5);
RAM acima de 600 MB com todos os processos (F0.7 S4); faixas paralelas colidindo em
`packages/shared/src/methods`.

## Reversibilidade

Média. Envelope, capability e `ToolDef` são contratos com teste. Trocar o transporte é local ao gateway
e ao gerador. Juntar `core` e `agent-host` depois é barato; separá-los depois seria caro.
