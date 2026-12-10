# ADR-004 — Preview multi-serviço: manifesto, supervisor, recarga, diagnóstico e escopo por gate

Status: PROPOSTO (aguarda revisão independente) · Data 2026-12-10 · Autor: arquiteto de segurança (Claude Opus)

Fontes: `auditoria/ARGON_PREVIEW_ENGINE_V3.md` (arquitetura, §5 estados, AC-01..AC-14),
`auditoria/ARGON_FRAMEWORK_ACCEPTANCE.csv` (FW01..FW20), `docs/handoff/09-10-modulos-contratos-requisitos.md`
§2 C5/C7, §4.2 e §6 (A3, A4, A5, B2, B5), Plano V3.2 §5 e §11, `docs/handoff/03-descobertas-nexus.md` (achados 17,
18 e "preview sem ciclo de vida de processo"), `docs/handoff/04-auditoria-open-lovable.md` M11.
Dependências: execução e rede pelo ADR-002 (`sandbox.run`, `ownsPort`, `setCpuCap`, EgressGuard); eventos, RPC,
capabilities e `ToolDef` pelo ADR-001; ciclo do agente pelo ADR-003; tabelas, journal e blobs pelo ADR-005.

## Contexto

O preview é a metade direita do produto (~70%) e a prova do MV-1 ("vê a mudança no preview"). O Nexus tem
dev server + `WebContentsView` sandboxed, mas sem encerrar árvore de processos, sem health HTTP, sem guarda de
rede e sem limite de recurso (03, achados 17–18). O Open Lovable usa iframe com `allow-scripts allow-same-origin
allow-popups` (04 M11). O Preview Engine V3 desenhou a árvore `PreviewSupervisor → ProjectRuntime →
ServiceRuntime/ViewRuntime` e 14 critérios, mas deixou em aberto o manifesto de serviços, o Compose, o roteiro
de login, o seletor de elemento sem IPC, o tempo de suspensão e o que é obrigatório em cada fase. Há ainda
três conflitos de planejamento: requisitos F-PRV em F3 com o MV-1 em F2 (A3), AC-03/AC-05 atribuídos ao MV-1
mas dependentes de módulos F3 (A4), e 20 frameworks exigidos no G3 com 12 deles agendados para F10 (A5).

## Decisão

### D1. Manifesto de serviços do projeto

1. Arquivo `argon.services.json` na raiz do projeto, versionado com ele (é configuração do projeto, não estado;
   pedido de exceção à D2.3 do ADR-005). Ele é
   **entrada não confiável**: comandos dele só rodam depois de aprovados (D1.6). Gerado pela descoberta
   automática quando não existe; editado pelo usuário ou pelo agente via broker (com checkpoint).
2. Schema (especificação; validado por zod na fronteira, ADR-001):

```ts
interface ServiceManifestV1 {
  version: 1;
  primary: ServiceId;                          // serviço exibido no preview
  services: ServiceDef[];                      // 1..8; ids únicos
}
type ServiceId = string;                       // /^[a-z][a-z0-9-]{0,31}$/
interface ServiceDef {
  id: ServiceId;
  kind: 'dev-server' | 'static' | 'api' | 'worker' | 'compose';
  adapter: `FW${number}` | 'custom';           // FRAMEWORK_ACCEPTANCE; 'custom' = não homologado
  cwd: string;                                 // relativo à raiz; validado pelo jail (ADR-002 D6)
  run?: { argv: [string, ...string[]] };       // ausente em 'static' (servidor embutido) e 'compose'
  port?: { env?: string; argTemplate?: string[] };   // ex.: env 'PORT' ou ['--port', '{port}']
  ready: {
    announce?: string;                         // regex aplicada ao stdout sem ANSI; só acelera
    http: { path: string; expect?: number[] }; // padrão expect = 200..399
    timeoutMs?: number;                        // padrão 90 000; 'static' 10 000; teto 180 000
  };
  health?: { path: string; intervalMs?: number; failThreshold?: number };  // padrão 5 000 / 3
  hmr: 'native' | 'reload' | 'none';
  hotUpdatePattern?: string;                   // regex de URL que prova HMR aplicado (D4)
  dependsOn?: ServiceId[];                     // ordem de partida; ciclo → manifesto inválido
  env?: Record<string, string>;                // não secreto; chaves /^[A-Z][A-Z0-9_]{0,63}$/
  secrets?: string[];                          // ids de concessão (ADR-002 D9), nunca valor
  egress?: string[];                           // hosts pedidos; viram allowlist só com aprovação
  limits?: { memoryMB?: number; cpuPercent?: number };
  compose?: { file: string; services?: string[] };   // só kind 'compose' (D8)
  routes?: { entry?: string };                 // rota inicial do preview, padrão '/'
}
```

3. Descoberta automática (por diretório candidato: raiz e pacotes de workspace):
   - gerenciador de pacotes pelo lockfile: `package-lock.json`→npm, `pnpm-lock.yaml`→pnpm, `yarn.lock`→yarn,
     `bun.lock`/`bun.lockb`→bun. **Mais de um lockfile no mesmo diretório** → `AMBIGUOUS_LOCKFILE`, nada é
     iniciado, a UI lista os arquivos e pede a escolha; a escolha não apaga nada sozinha (remoção do lockfile
     excedente é ação com checkpoint). `packageManager` do `package.json` divergente do lockfile → mesmo código.
   - adapter pela assinatura de arquivo + dependência declarada: `vite.config.*` + `vite`→FW01/03/06 conforme
     plugin (`@vitejs/plugin-react`, `@vitejs/plugin-vue`, `@sveltejs/*`); `next.config.*` ou dep `next`→FW02;
     `nuxt.config.*`→FW04; `angular.json`→FW05; `astro.config.*`→FW07; só `index.html` sem `package.json`→FW08;
     `express`/`fastify`/`@nestjs/core` com script `dev|start`→FW09/10/11; `pyproject.toml`/`requirements.txt`+
     `fastapi|django|flask`→FW12/13/14; `artisan`→FW15; `go.mod`→FW16; `Cargo.toml`+`axum`→FW17; `*.csproj` web→FW18;
     `compose.yaml|docker-compose.yml`→FW19; `app.json`+`expo`→FW20 (corrige B2: detecção por stack).
   - mais de um adapter de front no mesmo diretório, ou mais de um app candidato a `primary` no workspace →
     `AMBIGUOUS_FRAMEWORK`: nada inicia; o usuário escolhe; a escolha é gravada no manifesto.
4. Manifesto existente e inválido (schema, ciclo em `dependsOn`, `cwd` fora do jail, `argv` vazio) →
   `MANIFEST_INVALID` com caminho JSON do erro; nunca é "consertado" em silêncio.
5. Adapter `custom` ou sem homologação aparece como **"não homologado"** na UI (Preview Engine §4).
6. Confiança: o hash SHA-256 do manifesto canônico + hash do lockfile é aprovado pelo usuário com os `argv`
   literais visíveis (F-PRJ-07); o hash aprovado fica no banco do app (ADR-005), não no projeto. Hash mudou →
   o serviço afetado volta a `AWAITING_APPROVAL`. `egress` pedido no manifesto só vira allowlist pelo fluxo do
   ADR-002 D8.5.

### D2. Máquina de estados do serviço (especificação)

| estado | significado | transições (evento → destino) |
|---|---|---|
| `DECLARED` | manifesto válido, nada rodando | `start` → `AWAITING_APPROVAL` ou `STARTING` (hash já aprovado) |
| `AWAITING_APPROVAL` | argv/hash ainda não aprovados | `approved` → `STARTING` · `denied` → `DECLARED` |
| `BLOCKED` | `sandbox.run` devolveu `BLOCKED_*`, ou dependência em `FAILED` | `profileChanged`/`backendAvailable` → `DECLARED` |
| `STARTING` | `sandbox.run` em curso, porta alocada | `spawned` → `PROBING` · `runError` → `FAILED` |
| `PROBING` | prontidão tripla em curso (D3.3) | `ready` → `READY` · `exit` → `RESTARTING` · `timeout` → `FAILED` (diag. `timeout`) |
| `READY` | as três condições verdadeiras | `healthFail×N` → `UNHEALTHY` · `exit` → `RESTARTING` · `hidden 5 min` → `THROTTLED` · `stop` → `STOPPING` |
| `THROTTLED` | view oculta; CPU limitada a 5% | `visible` → `READY` (sem reprobe se TCP ok) · `hidden 30 min` ou `lruEvict` → `STOPPING` |
| `UNHEALTHY` | health falhou N vezes seguidas | `healthOk` → `READY` · `restartPolicy` → `RESTARTING` |
| `RESTARTING` | árvore morta, aguardando backoff (1 s, 4 s, 16 s) | `backoffDone` → `STARTING` · 4ª tentativa em 5 min → `FAILED` (diag. `service-down`) |
| `FAILED` | desistiu; última view válida + overlay de erro | `start` (usuário/agente) → `STARTING` |
| `STOPPING` | `kill()` da árvore em curso | `exited` → `STOPPED` (≤ 5 s; depois disso → `FAILED` + alerta) |
| `STOPPED` | parado de propósito; captura da última tela guardada | `start`/`visible` → `STARTING` |

Cada transição emite `preview.state` (durável; entrega: ADR-001) com `projectId`, `serviceId`,
`from`, `to`, `reason`, `runId`. O agente vê o estado pela ferramenta `preview.status` (D5.3).

### D3. Supervisor de serviços (M27/M28)

1. Árvore de processos: um `sandbox.run({op:'service.dev'})` por serviço (ADR-002 D10), no
   `runner:<projectId>` (ADR-001); a view e a sessão CDP ficam no `main`; o handle carrega o
   Job Object (ou container). Ordem de partida pelo `dependsOn` (topológica); um serviço só parte quando as
   dependências estão `READY`.
2. Porta: o supervisor escolhe `p = 41000 + (fnv1a(projectId+serviceId) mod 8000)`; se `bind` de teste falhar,
   porta efêmera do SO; 3 tentativas. Injetada por `port.env`/`port.argTemplate` e `HOST=127.0.0.1`. Se o
   processo escutar em outra porta, a porta real é a encontrada por `ownsPort` (tabela TCP dos PIDs do job);
   emite diagnóstico `port` e passa a usá-la. Container: porta publicada só em `127.0.0.1`.
3. Prontidão tripla (todas verdadeiras ao mesmo tempo): (a) **vivo** — o run não terminou e o job tem ≥ 1
   processo; (b) **porta aceita** — `connect` TCP a `127.0.0.1:p` conclui; (c) **HTTP responde a rota
   esperada** — `GET ready.http.path` com status em `expect`, corpo ≠ vazio, `Host: 127.0.0.1:p`. Backoff 100 ms
   dobrando até 2 s; casar `announce` dispara sondagem imediata. Funciona sem anúncio (S04).
4. Health: a cada `health.intervalMs` enquanto `READY`; `failThreshold` falhas seguidas → `UNHEALTHY`.
   Sem `health` declarado, usa `ready.http.path`. Em `THROTTLED`, só TCP a cada 30 s.
5. Reinício: queda inesperada ou `UNHEALTHY` sem recuperação em 15 s → `RESTARTING`, no máximo 3 em 5 min.
6. Órfãos: cada run está em `exec_record` (`kind='service'`, ADR-005) com `pid`, `pid_started_at` e
   rótulo `argon.install=<id>`/`argon.run=<runId>` no container. Na partida, antes de qualquer UI,
   o supervisor encerra todo registro sem `ended` cujo PID ainda exista **com o mesmo horário de criação**
   (evita matar PID reciclado) e todo container com o rótulo da instalação. Resultado vira evento e log.
7. LRU e suspensão: no máximo 3 projetos com serviços ativos (configurável 1–5). Projeto visível nunca é
   suspenso. Oculto por 5 min → `THROTTLED` (CPU 5% via `setCpuCap`, sockets e HMR preservados); oculto por
   30 min, ou 4º projeto aberto (sai o menos recente) → `STOPPED` com captura da última tela; reabrir parte de
   novo sem reinstalar.
8. Limites por serviço (padrão, ajustável no manifesto até o teto do perfil): 2048 MB, 50% da CPU, 256
   processos; por projeto 4096 MB. Estouro → o job mata → diagnóstico `resource-limit` (T16).

### D4. Recarga do preview após escrita do broker e medição save→repaint

1. O broker, depois do commit no journal, emite `fs.changed {projectId, paths[], journalId, t0}` (evento do
   ADR-001; `t0` = `process.hrtime` no commit, relógio QPC comum aos processos da máquina).
2. `hmr:'native'`: o ARGON **não** recarrega. Observa na sessão do preview (`webRequest.onCompleted`, sem
   script na página) uma requisição que case `hotUpdatePattern` (Vite: `\?t=\d+` no caminho do módulo; Next:
   `\.hot-update\.(json|js)`) em até 1 500 ms. Sem isso, e se algum path alterado estiver sob `src/`/`app/`/
   `pages/` → `webContents.reload()` com debounce de 300 ms. Três recargas de fallback seguidas sem sucesso
   (página não chega a `did-finish-load` em 10 s) → `RESTARTING`.
3. `hmr:'reload'` → `reload()` com debounce 300 ms; `hmr:'none'` → nada (usuário recarrega).
4. Medição (harness e telemetria opcional, nunca ligada por padrão): o main anexa `webContents.debugger`
   (CDP) e cria um *isolated world* `argon-probe` (`Page.createIsolatedWorld`); nele um `MutationObserver` +
   duplo `requestAnimationFrame` chama um binding criado com `Runtime.addBinding({executionContextName:
   'argon-probe'})`, invisível ao mundo principal da página. `t1` = `hrtime` no main quando o binding chega.
   save→repaint = `t1 − t0` (inclui o transporte CDP: medida conservadora). A página pode atrasar a própria
   pintura, mas não alcança o binding.

### D5. Diagnóstico tipado entregue ao agente (M29)

1. Tipo (especificação):

```ts
type DiagnosticKind = 'compile' | 'runtime' | 'http' | 'network' | 'missing-package'
  | 'timeout' | 'service-down' | 'resource-limit' | 'port' | 'blocked';
interface PreviewDiagnostic {
  id: string; projectId: string; serviceId: string; kind: DiagnosticKind;
  severity: 'error' | 'warning'; source: 'stdout' | 'console' | 'http' | 'egress' | 'supervisor';
  file?: string; line?: number; column?: number;   // relativo ao projeto, conferido pelo jail
  message: string; excerpt?: string;               // redigidos (ADR-002 L4), ≤ 4 KB cada
  fingerprint: string; count: number; firstAt: string; lastAt: string; afterJournalId?: string;
}
```

2. Fontes: parsers por adapter no stdout/stderr (Vite, Next, tsc, Angular, Astro…); CDP `Runtime.exceptionThrown`
   e `Log.entryAdded`; `webRequest` (status ≥ 500, falha de carga, `did-fail-load`); EgressGuard (`network`);
   supervisor (`timeout`, `service-down`, `resource-limit`, `port`, `blocked`). Deduplicação por `fingerprint`.
3. Entrega: evento `diag.reported` (ADR-001) e ferramentas somente-leitura do catálogo do MV-1 (ADR-001)
   `diag.recent` e `preview.status({since?: journalId, waitMs?: ≤3000})` → estado dos serviços + diagnósticos desde aquela
   escrita (espera o `settle`). Texto de página e de log é **dado não confiável**: vai ao agente marcado como
   tal (formato: ADR-003), truncado e redigido; nunca vira instrução nem comando.
4. Meta: erro de compilação → diagnóstico com arquivo e linha em ≤ 2 s (AC-03); ≤ 2,5 s p95 de ponta a ponta (G5).

### D6. Captura de tela

Viewport: `webContents.capturePage()`. Página inteira: CDP `Page.captureScreenshot({captureBeyondViewport:true,
format:'png'})`, altura máxima 16 384 px (acima disso: recorte declarado). PNG vai para o blob store do projeto
(ADR-005) e serve AC-07, F-PRV-06 (capa) e o diff visual (AC-14). Preview responsivo: CDP
`Emulation.setDeviceMetricsOverride` com 390/768/1280/1536 px.

### D7. Seletor de elemento sem preload e sem IPC

1. Mecanismo: modo de inspeção nativo do CDP — `Overlay.setInspectMode({mode:'searchForNode'})`; o clique
   do usuário gera `Overlay.inspectNodeRequested{backendNodeId}` no main. O realce é desenhado pelo próprio
   Chromium (`Overlay.highlightNode`), fora do DOM da página. Nenhum script entra no mundo principal, nenhum
   canal sai da página: a página não tem como emitir um "clique de seletor" falso.
2. Identificador estável: `data-argon-loc="<arquivo>:<linha>:<coluna>"` inserido no código servido pelo
   transform de desenvolvimento do adapter (F4: plugin de Vite carregado por config-wrapper do ARGON; Next
   decidido em F4). O main lê o atributo por `DOM.getAttributes`. Como a página pode forjar o atributo, ele é
   **pista**: o editor confere no fonte (jail) que tag e texto batem naquela posição; não batendo, ou sem
   atributo, devolve seletor estrutural + hash de texto com `confidence:'unstable'` (AC-13 exige estável →
   só `confidence:'stable'` conta).
3. Isto substitui o "overlay injetado em shadow DOM" do Preview Engine §3 e §7.

### D8. Compose / multi-serviço

1. Só no perfil PARANOID (precisa do backend `container`, ADR-002). Em outro perfil: `BLOCKED` com remédio.
2. O ARGON roda `docker compose -f <file> config --format json` (normaliza, sem subir nada) e rejeita com
   lista: `privileged`, `network_mode: host`, `pid: host`, `ipc: host`, `userns_mode: host`, `cap_add`,
   `devices`, `security_opt` com `unconfined`, montagem do `docker.sock`, bind mount fora da raiz do projeto,
   porta publicada fora de `127.0.0.1`.
3. Sobe com arquivo de override gerado: rede `internal` por projeto + proxy de egresso, rótulos `argon.*`,
   limites, portas em `127.0.0.1`; projeto Compose `argon-<projectId>`. Cada serviço vira `ServiceRuntime`
   filho, com prontidão pelo `healthcheck` do Compose quando houver, senão a tripla na porta publicada.
4. Parar: `docker compose down --remove-orphans` (volumes preservados). `down -v` só ao remover o projeto,
   com confirmação (dado do usuário).

### D9. Roteiro de login (AC-11)

Declarativo, sem JavaScript, guardado no banco do app por projeto (ADR-005), credencial só por referência ao
cofre. Executado pelo main via CDP (`DOM.querySelector`, `Input.insertText`, `Input.dispatchMouseEvent`).

```ts
interface LoginScriptV1 {
  version: 1; serviceId: string; startPath: string; maxDurationMs?: number;   // padrão e teto 30 000
  steps: Array<
    | { op: 'fill'; selector: string; value: { literal: string } | { secret: SecretGrantId } }
    | { op: 'click'; selector: string }
    | { op: 'waitFor'; selector?: string; urlMatches?: string; timeoutMs: number }
    | { op: 'assert'; selector?: string; urlMatches?: string }>;
}
```

Cookies ficam na partição do projeto. Valor de `secret` nunca entra em log, diagnóstico, captura do inspetor
nem contexto do agente; o campo é preenchido e o passo registrado como `fill(<secret>)`.

### D10. Escopo por fase e por gate (resolve A3, A4, A5)

**Obrigatório no MV-1 (F2, G2):**
- manifesto v1 restrito a 1 serviço, `kind` `dev-server` ou `static`, adapters FW01 e FW08; descoberta com
  rejeição de lockfile/framework ambíguo; aprovação por hash;
- máquina de estados D2 completa exceto `THROTTLED`; prontidão tripla; reinício; varredura de órfãos;
  kill-on-close; porta automática; limites padrão;
- view com L6 inteiro (ADR-002 D2), bounds, navegar/voltar/recarregar;
- recarga D4.2 para Vite; save→repaint **medido e registrado**, meta não bloqueia G2;
- diagnóstico mínimo: `compile` (parser Vite), `timeout`, `service-down`, `blocked`, `resource-limit`, e a
  ferramentas `preview.status` e `diag.recent`;
- rede do preview no MV-1: a sessão só alcança a origem do próprio serviço; todo o resto negado e registrado
  (forma restrita de AC-05, "allowlist vazia").
- Critérios do G2 para o preview: **AC-01, AC-03 (Vite), AC-04, AC-05-MV1, AC-08**; FW01 e FW08 `VERIFIED`.

**F3 (parte de G3):** multi-serviço, Compose (D8), health periódico, LRU/`THROTTLED`, diagnóstico com todos os
tipos e parsers dos adapters obrigatórios, captura (D6), inspetor de rede, roteiro de login (D9), detecção de
rotas; AC-02, AC-05 completo, AC-06, AC-07, AC-09, AC-10, AC-11, AC-12; F-PRV-04, F-PRV-06, F-PRV-07; S04
completo, S05, S06, S25. **F4:** AC-13 (D7), F-PRV-08, S07. **F5:** AC-14 junto com S08.

**Frameworks por gate:**

| gate | exigência |
|---|---|
| G2 | FW01, FW08 `VERIFIED` |
| G3 | FW01–FW09 e FW19 `VERIFIED` (FW09 é o "api" do AC-09; FW19 é o AC-10); FW10–FW18 e FW20 com linha preenchida, podendo ser `NOT_TESTED` com fase F10 declarada |
| G4/G5 | as 20 linhas com classe final (`VERIFIED`/`PARTIAL`/`UNSUPPORTED`/`BLOCKED`), sem `PENDING` nem `NOT_TESTED`; FW01–FW09 e FW19 `VERIFIED` |

**Correções propostas aos documentos (não aplicadas por este ADR):**
1. `ARGON_REQUIREMENTS_TRACEABILITY_MATRIX.csv`: F-PRV-01, F-PRV-02, F-PRV-03, F-PRV-05 e S04 → F2; F-PRV-08 → F4;
   teste de F-PRJ-01 ("renderiza preview") passa a ser verificado em F2. S03/S29 → F2 no escopo do backend do MV-1 (ADR-002).
2. `ARGON_MODULE_RESPONSIBILITY_MATRIX.csv`: M27 "AC-01..AC-05 (MV-1)" → "AC-01, AC-03 (Vite), AC-04, AC-05-MV1,
   AC-08"; M29 "mínimo em F2 (contrato + parser Vite)"; M25 "mínimo em F2 (regra da sessão do preview)".
3. `ARGON_FRAMEWORK_ACCEPTANCE.csv`: colunas `Obrigatório em` (G2/G3/G4) e `Resultado`; FW09 e FW19 → F3;
   detecção por stack (B2).
4. `ARGON_RELEASE_GATES.md` G3 (linha 53): "FW01–FW09 e FW19 VERIFIED; demais com fase declarada"; G4/G5
   (linha 101): "20 com classe final".
5. `ARGON_PREVIEW_ENGINE_V3.md`: §3/§7 seletor via Overlay do CDP; §4 fases (Express e Compose em F3); §5
   "N minutos" = 5 (`THROTTLED`) e 30 (`STOPPED`); §6 acrescentar AC-05-MV1.
6. Goal Master e Plano: "8 frameworks obrigatórios em F3" → 10; "preview mínimo" sai de F1 e vai para F2 (B5).

## Alternativas consideradas

| alternativa | por que foi rejeitada |
|---|---|
| iframe no renderer | permissões amplas e mesma origem do app (04 M11); a moldura fixa `WebContentsView` |
| prontidão só por anúncio no stdout (Nexus) | dev server silencioso nunca sobe; tempo de anúncio ≠ servidor pronto |
| overlay do seletor injetado (shadow DOM) ou preload | exige script no mundo principal e um canal de volta: viola L6; a página pode forjar cliques |
| `Runtime.addBinding` no mundo principal para medir/selecionar | dá à página uma função que fala com o main |
| manifesto no banco do app | some ao clonar/compartilhar o projeto; a autoridade (aprovação) é que fica no banco |
| suspender processos (`NtSuspendProcess`) quando oculto | derruba WebSocket de HMR e dá timeout no cliente; CPU cap mantém conexões |
| Compose em BALANCED | depende de daemon Docker com privilégio; não há isolamento equivalente no host |
| sempre `reload()` após escrita | perde estado da página e piora save→repaint; HMR nativo primeiro |

## Consequências

- O main mantém uma sessão CDP por preview (`webContents.debugger`); se o usuário abrir DevTools, as duas
  sessões coexistem (Chromium aceita múltiplos clientes) — testado em F0.2.
- O transform `data-argon-loc` altera o código servido em desenvolvimento (não o fonte); fica restrito a F4.
- PARANOID com projeto em NTFS montado no container pode exigir polling de arquivos (sem inotify): o custo
  em save→repaint é medido na F0.2 e decide se o MV-1 roda em BALANCED ou PARANOID nesta máquina.
- O MV-1 fica menor e verificável; F3 herda multi-serviço, Compose e homologação ampla.

## Requisitos e ameaças cobertos

F-PRV-01..08 (por fase em D10), F-PRJ-01, F-PRJ-03 (20 trocas: AC-06), F-PRJ-07, F-SYS-03 (abas retidas: partição
por projeto); S04, S05, S06, S07, S08 (AC-14), S25; AC-01..AC-14; T6, T10, T14, T16; Plano §11 (1ª prévia ≤ 75 s p95,
save→repaint ≤ 400 ms p95, diagnóstico ≤ 2,5 s). Módulos M24, M25, M27, M28, M29, M30.

## O que os spikes da F0 precisam provar

**F0.2 — preview Vite, 5 medições.** Fixture: `create-vite` versão fixada, template `react-ts`, lockfile
versionado no spike; backend: o que a F0.5 declarar `AVAILABLE` (repetir em cada um), mais `host-job` como
controle. Electron com `WebContentsView` configurada como em ADR-002 D2/L6.

| # | medição | como | repetições | alvo |
|---|---|---|---|---|
| M1 | partida → `READY` (tripla) | `sandbox.run` até as 3 condições; uma rodada com `--logLevel silent` (sem anúncio) | 5 frias + 5 quentes | AC-01: ≤ 4 s quente |
| M2 | `READY` → primeira pintura | CDP `Page.lifecycleEvent` `firstContentfulPaint` | 5 | AC-01: partida→pintura ≤ 6 s |
| M3 | save→repaint | 20 edições de texto em `src/App.tsx` por broker de teste (escrita atômica do ADR-002 D6), medição D4.4 | 20 | p95 ≤ 400 ms (provisória, G5) |
| M4 | erro de compilação → `diag.reported` com arquivo e linha | inserir erro de sintaxe; medir `t0`→evento | 5 | ≤ 2 s (AC-03) |
| M5 | fechar o app com o preview `READY` | contar processos do job/containers com rótulo após 5 s; repetir com `taskkill /F` no main e conferir a varredura na partida seguinte | 5 + 5 | 0 órfão (AC-04) |

Critério binário do spike: PASS sse (a) as 5 medições têm dados brutos gravados com mediana e p95 em
`docs/goal/evidence/F0.2.json`; (b) M1 atinge `READY` também sem anúncio; (c) M4 ≤ 2 s em 5/5; (d) M5 = 0 órfão
em 10/10; (e) HMR detectado por `hotUpdatePattern` em ≥ 19/20 edições de M3. Alvos de M1–M3 fora da meta não
reprovam o spike: viram registro em `DECISIONS.md` (metas são provisórias até G1).

**F0.3** — sem item próprio deste ADR; o jail usado pela escrita de M3 é o do ADR-002. **F0.5** — o
controle positivo N7 (host alcança o dev server isolado) do ADR-002 decide quais backends servem `service.dev`.

## Em aberto / riscos

| item | dono | prazo |
|---|---|---|
| Transform `data-argon-loc` para Next (SWC) e demais adapters do F4 | arquiteto de preview do F4 | abertura da F4 |
| Se só `container` passar na F0.5 e M3 com polling ficar > 400 ms p95: decidir entre BALANCED obrigatório para o MV-1 ou projeto em volume Linux com sincronização | arquiteto de segurança + proprietário | fim da F0.2, antes de G1 |
| Parsers de diagnóstico dos adapters FW02–FW09/FW19 | engenheiro de F3 (DSH) | junto com a homologação de cada FW em F3 |
| `hotUpdatePattern` de Angular/Astro/Svelte (detecção de HMR) | engenheiro de F3 | homologação de cada FW |
| Página que trava a própria pintura distorce M3 (aceito: medição conservadora) | — | declarado |
| Pedidos ao ADR-005: aceitar `argon.services.json` na raiz como configuração (exceção à D2.3); hash aprovado do manifesto; `LoginScriptV1` por projeto; `exec_record` de serviço sem `tool_call_id` | arquiteto do ADR-005 | revisão da F0.1 |
| Aplicação das correções da D10 nos documentos | orquestrador (gestor) após revisão deste ADR | antes de G1 |

## Reversibilidade

Alta para D3–D6 (implementação atrás de `sandbox.run` e de eventos). Média para D1 (formato de arquivo
versionado: mudança exige `version: 2` e migração). D7 é reversível só para outra solução **sem** canal da página
para o main; voltar a overlay injetado exige revisar o ADR-002 L6.
