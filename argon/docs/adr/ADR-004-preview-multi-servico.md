# ADR-004 — Preview multi-serviço: manifesto, supervisor, recarga, diagnóstico e escopo por gate

Status: **ACEITO v2** · Data 2026-12-10 ·
v1: arquiteto de segurança (Claude Opus) · v2 conciliada: arquiteto-chefe (Claude Opus)

Comum e **não redefinido aqui** (ADR-000): processos (§1), erros (§2), escrita atômica (§3), eventos
(§4), `exec_record` (§5.1), `project_deps_state` (§5.3), spike F0.2 (§7.2), decisões pendentes (§9),
ameaças (§10). Execução e rede: ADR-002 (`sandbox.run`, `owns`, L6, D8, D9). Ferramentas e eventos:
ADR-001.

## Contexto

O preview é ~70 % da tela e a prova do MV-1. **Base real:** `components/projects/ProjectPreview.tsx:37`
usa `<iframe sandbox="allow-scripts" srcDoc>` (origem opaca, correto para o fluxo novo) alimentado por
`lib/projects/preview.ts`, que compila o snapshot em memória com esbuild, PostCSS e Tailwind de
configuração fixa, sem executar scripts do projeto e com allowlist de 10 pacotes — sem dev server, sem
HMR, sem processo do projeto, e sem teto de CPU (N9). O MV-1 exige dev server real supervisionado
(Plano §5, capacidades 3, 7, 8). O ARGON desktop não tem servidor HTTP próprio, então não há colisão
entre "servidor do produto" e "servidores dos projetos" (Codex §5): só existem servidores de projeto.
Conflitos de planejamento (A3, A4, A5 do handoff 09-10) tratados em D10.

## Decisão

### D1. Manifesto de serviços do projeto — NOVO

1. `argon.services.json` na raiz do projeto, versionado com ele: é **configuração do projeto, não
   estado** (aceito pelo ADR-005 D2.3). Entrada não confiável: comandos só rodam após aprovação (D1.6).
   Gerado pela descoberta quando não existe; editado pelo usuário ou pelo agente via broker.
2. Schema (zod na fronteira):

```ts
interface ServiceManifestV1 { version: 1; primary: ServiceId; services: ServiceDef[] /* 1..8 */ }
type ServiceId = string;                         // /^[a-z][a-z0-9-]{0,31}$/
interface ServiceDef {
  id: ServiceId; kind: 'dev-server' | 'static' | 'api' | 'worker' | 'compose';
  adapter: `FW${number}` | 'custom'; cwd: string;            // relativo; validado pelo jail
  run?: { argv: [string, ...string[]] };
  bind?: { hostArg?: string[]; portArg?: string[]; env?: { host?: string; port?: string } };
                                                 // ex.: Vite { hostArg:['--host','{host}'], portArg:['--port','{port}','--strictPort'] }
  ready: { announce?: string; http: { path: string; expect?: number[] }; timeoutMs?: number };
  health?: { path: string; intervalMs?: number; failThreshold?: number };
  hmr: 'native' | 'reload' | 'none';
  dependsOn?: ServiceId[]; env?: Record<string, string>; secrets?: string[]; egress?: string[];
  limits?: { memoryMB?: number; cpuPercent?: number };
  compose?: { file: string; services?: string[] }; routes?: { entry?: string };
}
```

   Mudança da v1: sai `hotUpdatePattern` (HMR detectado por CDP, D4) e entra `bind` (D3.2).
3. Descoberta (raiz e pacotes de workspace): gerenciador pelo lockfile; **mais de um lockfile** ou
   `packageManager` divergente → `LOCKFILE_REJECTED{reason:'AMBIGUOUS'}`, nada inicia, a escolha não
   apaga nada sozinha. Adapter por assinatura de arquivo + dependência (`vite.config.*`→FW01/03/06,
   `next.config.*`→FW02, … `compose.yaml`→FW19, `app.json`+`expo`→FW20). Mais de um candidato a
   `primary` → `AMBIGUOUS_FRAMEWORK` como `detail.reason` de `VALIDATION_FAILED`; o usuário escolhe.
4. Manifesto inválido → `VALIDATION_FAILED` com o caminho JSON do erro; nunca consertado em silêncio.
5. Adapter `custom` aparece como "não homologado".
6. Confiança: hash SHA-256 do manifesto canônico + hash do lockfile aprovado pelo usuário com os `argv`
   literais visíveis (aprovação R2, ADR-000 §6); hash guardado em `project_policy.manifest_sha256`.
   Hash mudou → serviço volta a `AWAITING_APPROVAL`.

### D2. Máquina de estados do serviço — NOVO

| Estado | Transições |
|---|---|
| `DECLARED` | `start` → `AWAITING_APPROVAL` ou `STARTING` (hash aprovado) |
| `AWAITING_APPROVAL` | `approved` → `STARTING` · `denied` → `DECLARED` |
| `BLOCKED` | `ISOLATION_UNAVAILABLE`/`BLOCKED_PROFILE`/`DEPS_STALE`, ou dependência em `FAILED`; `profileChanged`/`backendAvailable`/`depsInstalled` → `DECLARED`. Enquanto `BLOCKED`, a view mostra o **preview estático** (D11) |
| `STARTING` | `spawned` → `PROBING` · `runError` → `FAILED` |
| `PROBING` | `ready` → `READY` · `exit` → `RESTARTING` · `timeout` → `FAILED` |
| `READY` | `healthFail×N` → `UNHEALTHY` · `exit` → `RESTARTING` · oculto 5 min → `THROTTLED` · `stop` → `STOPPING` |
| `THROTTLED` | `visible` → `READY` · oculto 30 min ou LRU → `STOPPING` |
| `UNHEALTHY` | `healthOk` → `READY` · sem recuperação em 15 s → `RESTARTING` |
| `RESTARTING` | backoff 1 s, 4 s, 16 s → `STARTING` · 4ª em 5 min → `FAILED` |
| `FAILED` | `start` → `STARTING` |
| `STOPPING` | `exited` → `STOPPED` (≤ 5 s; senão `FAILED` + alerta) |
| `STOPPED` | `start`/`visible` → `STARTING` |

Cada transição grava `preview.state` durável (ADR-001 D9) com `projectId`, `serviceId`, `from`, `to`,
`reason`, `runId`.

### D3. Supervisor de serviços (M27/M28) — NOVO

1. Um `sandbox.run({op:'service.dev', startedBy:'user'|'agent'|'supervisor'})` por serviço, no
   `runner:<projectId>`; a view e a sessão CDP ficam no `main`. Ordem topológica por `dependsOn`.
2. **Host e porta (corrige DeepSeek O5):** porta `p = 41000 + (fnv1a(projectId+serviceId) mod 8000)`;
   bind de teste falhou → porta efêmera do SO; 3 tentativas. Host e porta vão pelo **argv do adapter**
   (`bind.hostArg`/`bind.portArg`; Vite: `--host 127.0.0.1 --port <p> --strictPort`); ambiente só quando
   o adapter declara `bind.env`. Valor do host por backend: `127.0.0.1` no host; `0.0.0.0` dentro do
   container com publicação só em `127.0.0.1:<p>`. Nunca `localhost`. Se o serviço escutar em outro
   endereço, o supervisor consulta `owns({family:4|6, port})` (tabela TCP IPv4 **e** IPv6 ∩ PIDs do
   job): achou em `[::1]:<p>` → usa `http://[::1]:<p>` (a guarda aceita `::1` só para porta do job);
   achou outra porta do job → passa a usá-la e emite diagnóstico `port`.
3. **Prontidão tripla:** (a) vivo — o run não terminou e o job tem ≥ 1 processo; (b) porta aceita —
   `connect` TCP ao endereço da D3.2 conclui; (c) HTTP responde — `GET ready.http.path` com status em
   `expect` (padrão 200..399). **Mudança da v1:** sai a exigência de corpo não vazio (302 sem corpo e
   APIs sem `/` ficavam presas). Backoff 100 ms dobrando até 2 s; casar `announce` antecipa a sondagem;
   funciona sem anúncio (S04).
4. Health a cada `intervalMs` (padrão 5 s, 3 falhas) em `READY`; só TCP a cada 30 s em `THROTTLED`.
5. Reinício: queda ou `UNHEALTHY` sem recuperação → `RESTARTING`, no máximo 3 em 5 min.
6. Órfãos: `exec_record` (ADR-000 §5.1, `kind='service'`, sem `tool_call_id` quando iniciado pelo
   usuário) + rótulos `argon.install=<id>`/`argon.run=<runId>` no container; varredura na partida antes
   da UI (regra em ADR-000 §5.1).
7. LRU e suspensão: até 3 projetos com serviços ativos (1–5); visível nunca é suspenso; 5 min oculto →
   `THROTTLED` (CPU 5 % por `setCpuCap`, sockets preservados); 30 min ou 4º projeto → `STOPPED` com
   captura da última tela. Reabrir parte sem reinstalar **se** `project_deps_state` = `installed` para o
   backend corrente (ADR-000 §5.3); senão `BLOCKED{DEPS_STALE}`.
8. Limites padrão por serviço: 2048 MB, 50 % CPU, 256 processos; 4096 MB por projeto; estouro → o job
   mata → diagnóstico `resource-limit` (T16).

### D4. Recarga após escrita do broker e medição save→repaint — NOVO

1. Depois do `COMMIT` da TXN-B (ADR-000 §3 W10), o `core` emite `fs.changed{projectId, paths[], opId,
   t0}` (efêmero; `t0` = `process.hrtime` no commit).
2. **Detecção de HMR (corrige DeepSeek O12):** o `main` lê, pela sessão CDP do preview, os quadros do
   WebSocket de HMR (`Network.webSocketFrameReceived` na conexão do cliente do adapter; Vite:
   `{"type":"update"}` ou `{"type":"full-reload"}`). `update` em até 1.500 ms → HMR aplicado, nada a
   fazer. `full-reload` → o próprio servidor recarrega; o ARGON **não** soma `reload()`. Nenhum quadro
   em 1.500 ms → `webContents.reload()`. Requisições da página não contam como prova (eliminado o
   falso positivo de `?t=`). Um temporizador por projeto agrega todos os `fs.changed` (debounce 300 ms).
   Três recargas de fallback sem `did-finish-load` em 10 s → `RESTARTING`.
3. `hmr:'reload'` → `reload()` com o mesmo debounce; `hmr:'none'` → nada.
4. Medição (harness; telemetria só opt-in): CDP `Page.createIsolatedWorld` `argon-probe` +
   `MutationObserver` + duplo `requestAnimationFrame` → binding `Runtime.addBinding` restrito ao mundo
   isolado; `t1` no `main`. save→repaint = `t1 − t0`; amostra com `t1 < t0` é descartada e contada.
5. Guarda, HMR e diagnóstico compartilham **um** despachante por evento de `session.webRequest`
   (ADR-002 D8); o comportamento de dois ouvintes é registrado no F0.2.

### D5. Diagnóstico tipado entregue ao agente (M29) — NOVO; ADAPTA a ideia de `check-vite-errors` da base

```ts
type DiagnosticKind = 'compile' | 'runtime' | 'http' | 'network' | 'missing-package'
  | 'timeout' | 'service-down' | 'resource-limit' | 'port' | 'blocked';
interface PreviewDiagnostic {
  id: string; projectId: string; serviceId: string; kind: DiagnosticKind;
  severity: 'error' | 'warning'; source: 'stdout' | 'console' | 'http' | 'egress' | 'supervisor';
  file?: string; line?: number; column?: number;   // relativo, conferido pelo jail
  message: string; excerpt?: string;               // redigidos, ≤ 4 KB
  fingerprint: string; count: number; firstAt: string; lastAt: string; afterOpId?: string;
}
```

Fontes: parsers por adapter em stdout/stderr; CDP `Runtime.exceptionThrown`/`Log.entryAdded`;
`webRequest`; EgressGuard; supervisor. Entrega: `diag.reported` (durável) e as ferramentas
somente-leitura `diag.recent` e `preview.status({sinceOpId?, waitMs ≤ 3000})`. Texto de página e log é
dado não confiável, marcado, truncado e redigido. Meta: compilação → diagnóstico com arquivo e linha em
≤ 2 s (AC-03).

### D6. Captura de tela — NOVO

Viewport: `capturePage()`. Página inteira: CDP `Page.captureScreenshot({captureBeyondViewport:true})`,
até 16.384 px. PNG no blob store do projeto (ADR-005 D4). Responsivo: `Emulation.setDeviceMetricsOverride`
390/768/1280/1536. (F3.)

### D7. Seletor de elemento sem preload e sem IPC — NOVO (F4)

CDP `Overlay.setInspectMode('searchForNode')` → `Overlay.inspectNodeRequested{backendNodeId}` no
`main`; realce pelo Chromium. Identificador `data-argon-loc="<arquivo>:<linha>:<coluna>"` inserido pelo
transform de desenvolvimento do adapter é só **pista**: o editor confere no fonte que tag e texto batem;
senão seletor estrutural com `confidence:'unstable'`. Substitui o overlay injetado do Preview Engine V3.

### D8. Compose — NOVO (F3)

Só PARANOID. `docker compose config --format json` normaliza sem subir; rejeita `privileged`,
`network_mode/pid/ipc/userns_mode: host`, `cap_add`, `devices`, `security_opt` com `unconfined`,
`docker.sock`, bind fora da raiz, porta fora de `127.0.0.1`. Sobe com override gerado (rede interna,
rótulos, limites, portas em `127.0.0.1`), projeto `argon-<projectId>`. Parar: `down --remove-orphans`;
`down -v` só ao remover o projeto, com confirmação.

### D9. Roteiro de login (AC-11) — NOVO (F3)

```ts
interface LoginScriptV1 { version: 1; serviceId: string; startPath: string; maxDurationMs?: number;
  steps: Array<{ op: 'fill'; selector: string; value: { literal: string } | { secret: SecretGrantId } }
    | { op: 'click'; selector: string } | { op: 'waitFor'; selector?: string; urlMatches?: string; timeoutMs: number }
    | { op: 'assert'; selector?: string; urlMatches?: string }> }
```

Guardado no banco do `core` por projeto (ADR-005 D3, tabela `preview_login_script`); executado pelo
`main` via CDP; valor de `secret` nunca entra em log, diagnóstico, captura nem contexto do agente.

### D10. Escopo por fase e por gate — NOVO (política de entrega do ARGON; adapta critérios de preview da base)

**MV-1 (G2):** manifesto v1 com 1 serviço (`dev-server` ou `static`), FW01 e FW08; descoberta com
rejeição de ambiguidade; aprovação por hash; estados D2 exceto `THROTTLED`; prontidão tripla; reinício;
órfãos; kill-on-close; porta e host por argv; limites padrão; view com L6 inteiro; recarga D4.2 para
Vite; save→repaint medido (meta não bloqueia G2); diagnósticos `compile` (Vite), `timeout`,
`service-down`, `blocked`, `resource-limit`; ferramentas `preview.status` e `diag.recent`; rede da
sessão só para as origens do próprio serviço (AC-05-MV1); preview estático da base como modo
fail-closed. Critérios do G2 para o preview: AC-01, AC-03 (Vite), AC-04, AC-05-MV1, AC-08; FW01 e FW08
`VERIFIED`. **Backend do MV-1:** PARANOID se provado, senão PERMISSIVE com consentimento (ADR-002 D3).

**F3 (G3):** multi-serviço, Compose, health periódico, LRU/`THROTTLED`, todos os diagnósticos,
captura, inspetor de rede, roteiro de login, BALANCED executando (AppContainer), AC-02, AC-05 completo,
AC-06, AC-07, AC-09..AC-12; F-PRV-04, F-PRV-06, F-PRV-07; S04 completo, S05, S06, S25. **F4:** AC-13,
F-PRV-08, S07. **F5:** AC-14 com S08.

| Gate | Frameworks |
|---|---|
| G2 | FW01, FW08 `VERIFIED` |
| G3 | FW01–FW09 e FW19 `VERIFIED`; FW10–FW18 e FW20 com linha preenchida (pode ser `NOT_TESTED` com fase F10) |
| G4/G5 | as 20 com classe final; FW01–FW09 e FW19 `VERIFIED` |

**Esforço e autorização:** antecipar F-PRV-01/02/03/05 e S04 para a F2 está quantificado em ADR-000 §9
(iii) e depende do proprietário; as correções nas fontes canônicas (matriz de rastreabilidade, matriz
de módulos, `FRAMEWORK_ACCEPTANCE`, `RELEASE_GATES` G3/G4, `PREVIEW_ENGINE_V3`, Goal/Plano) são
pendência do gestor **depois** dessa decisão, não aplicadas por este ADR.

### D11. Preview estático como modo fail-closed — REUSA `lib/projects/preview.ts`

Quando o serviço está `BLOCKED` (sem backend para o perfil, dependências desatualizadas, sem aprovação),
a view mostra o HTML compilado por `compileProject` (esbuild em memória, Tailwind de configuração fixa,
allowlist de pacotes, sem scripts do projeto, sem rede), servido por protocolo próprio à mesma
`WebContentsView` (partição do projeto, sem preload). **ADAPTA:** a compilação roda no
`runner:<projectId>` sob Job Object com teto de CPU e tempo (`sandbox.run({op:'preview.compile'})`,
corrige N9) e lê os arquivos do disco pelo jail, não do snapshot no banco. **SUBSTITUI** o `<iframe
srcDoc>` no renderer: o renderer só pede ao `main` que posicione a view (necessidade: L6 e o mesmo
contêiner para os dois modos).

## Alternativas consideradas

| Alternativa | Por que foi rejeitada |
|---|---|
| Manter só o iframe `srcDoc` da base | não roda dev server nem HMR (capacidades 7 e 8 do MV-1) |
| Descartar o compilador estático | o leigo ficaria sem preview enquanto a execução está bloqueada |
| Prontidão só por anúncio | dev server silencioso nunca sobe |
| HMR por padrão de URL (`?t=`) | falso positivo com requisições da página (DeepSeek O12) |
| `HOST` global no ambiente | não define família de endereço; container preso ao loopback interno não recebe a porta publicada |
| Overlay injetado ou preload para o seletor | script no mundo principal e canal de volta (viola L6) |
| Manifesto no banco | some ao clonar; a autoridade (aprovação) é que fica no banco |
| Suspender processos ocultos | derruba o WebSocket de HMR |
| Compose em BALANCED | daemon Docker privilegiado, sem isolamento equivalente no host |

## Consequências

- Uma sessão CDP por preview no `main` (também usada para HMR e diagnóstico).
- O preview do MV-1 depende do perfil: em PERMISSIVE com consentimento o servidor tem rede aberta
  (declarado); em PARANOID, HMR em volume montado pode exigir polling (custo medido no F0.2 se ADR-000
  §9 iv liberar).
- O transform `data-argon-loc` altera só o código servido em desenvolvimento (F4).

## Requisitos e ameaças

F-PRV-01..08 (por fase), F-PRJ-01, F-PRJ-03, F-PRJ-07, F-SYS-03; S04–S08, S25; AC-01..AC-14; T6, T10,
T14, T16 (testes e fases em ADR-000 §10); Plano §11 (metas G5, medidas).

## Spikes

F0.2 (ADR-000 §7.2). F0.5 N7 decide quais backends servem `service.dev`.

## Em aberto

ADR-000 §9 (iii) e (iv). Pendências com dono: transform `data-argon-loc` para Next/SWC (F4); parsers e
detecção de HMR de FW02–FW09/FW19 (F3, na homologação de cada FW); se o polling em PARANOID ficar acima
de 400 ms em save→repaint, decidir entre volume Linux com sincronização ou PERMISSIVE como padrão do
MV-1 (arquiteto de segurança + proprietário, fim do F0.2).

## Reversibilidade

Alta para D3–D6 e D11 (atrás de `sandbox.run` e eventos). Média para D1 (formato versionado). D7 só é
reversível para outra solução sem canal da página para o `main`.
