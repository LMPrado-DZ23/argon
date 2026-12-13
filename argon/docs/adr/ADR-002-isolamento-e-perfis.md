# ADR-002 — Isolamento de execução e perfis de segurança por projeto

Status: **ACEITO v2** · Data 2026-12-10 ·
v1: arquiteto de segurança (Claude Opus) · v2 conciliada: arquiteto-chefe (Claude Opus)

Comum e **não redefinido aqui** (ADR-000): processos e donos (§1), códigos de erro (§2), protocolo de
escrita atômica (§3), `exec_record` (§5.1), DDL de `project_policy` (§5.2) e `project_deps_state`
(§5.3), política de aprovação (§6), spikes F0.3/F0.5 (§7.3, §7.5), decisões pendentes (§9), ameaças
(§10). Este ADR é dono de: backends e roteamento, matriz operação × perfil, política de instalação,
regras do jail (M23), semântica do perfil, EgressGuard, ambiente do filho, cofre, `sandbox.run/check`.

## Contexto

O ARGON executa código que não escreveu. No Windows 11 sem elevação não há mecanismo único para
processo, disco, rede e credencial. Fatos desta máquina (medidos na v1 e na revisão DeepSeek, sem
elevação): integridade Média, sem WFP por processo nem isenção de loopback; Docker Desktop 29.10.1
(engine Linux, cgroup v2) com `node:22-alpine` e `node:22` já presentes; WSL2 com a distro `Ubuntu`
montando os discos em rw (não serve de fronteira); `LongPathsEnabled=0`; 8.3 aparentemente desligado em
`D:`; Developer Mode desligado (symlink NT exige); raiz do OneDrive e Documentos com `ReparsePoint`.

Base real: só camada léxica (`lib/security/input-validation.ts:61-76`, `normalizeProjectPath`: recusa
`..`, `.`, `\`, `:`, `%`, controles, `.git`, `.env*`, `.npmrc`, `.ssh`, `.aws`, e todo caractere fora de
`[a-z0-9_./ ()[\]@+-]`), sem handle nem reparse point (B3 mitigado, não resolvido); contrato de
container rootless sem chamador (`runtime/runner/policy.ts`); credenciais AES-256-GCM com chave-mestra
em arquivo `0o600` (`lib/settings/store.ts`, N5); nenhum Job Object.

## Decisão

### D1. Backends, um contrato — NOVO

| Backend | Composição | Perfil | Estado na F0 |
|---|---|---|---|
| `host-job` | token do usuário + Job Object | PERMISSIVE | prova completa (F0.5) |
| `host-appcontainer` | AppContainer por projeto + Job Object + ACL só ao SID do projeto | BALANCED | só sonda N1/N2/N7 (F0.5); implementação F3 |
| `container` | Docker Desktop, um container por projeto e serviço, rede interna, volume de `node_modules` | PARANOID | prova completa se ADR-000 §9 (iv) liberar |
| `wsl-distro` | distro dedicada sem automount nem interop | reserva PARANOID | fora da F0; F3 só se `container` falhar |

Cada backend publica `LayerReport` (o que cobre em L1..L8) produzido por **autoteste real** (D12). Regra
de roteamento (corrige DeepSeek O14): o roteador compara as camadas **exigidas pelo perfil** com o
`LayerReport`; `host-job` declara L2-filho, L3 e L5 = `N` e é `AVAILABLE` quando o seu autoteste
(N5, N6, N7) passa — PERMISSIVE aceita isso por definição; BALANCED exige L2-filho e L3 = `G`; PARANOID
exige `container` `AVAILABLE`. Nenhum chamador escolhe backend.

### D2. Mecanismo por camada no Windows 11 — NOVO

| Camada | Mecanismo | Garante | Não garante |
|---|---|---|---|
| L1 processo | Job Object criado antes do processo (`PROC_THREAD_ATTRIBUTE_JOB_LIST`), `KILL_ON_JOB_CLOSE`, sem breakaway, ≤ 256 processos, memória (padrão 2048 MB/serviço), CPU (50 %), `DIE_ON_UNHANDLED_EXCEPTION`, limites de UI; handle no `runner:<id>`. Container: `--pids-limit --memory --cpus` | árvore inteira morre; tetos (T6, T16) | disco, rede, credencial |
| L2 fs do agente | jail por handle (D6) + escrita atômica (ADR-000 §3), no `core` | leitura/escrita do agente só na raiz (T1–T4, T12) | o que um processo filho faz |
| L2 fs do filho | AppContainer: ACL só ao SID do projeto (pasta, home/temp/cache do sandbox, leitura do toolchain). Container: só o projeto montado, rootfs `--read-only` + tmpfs, `node_modules` em volume. `host-job`: nada | leitura/escrita fora negadas pelo SO | `host-job` não protege; AppContainer não protege objetos com `ALL APPLICATION PACKAGES` (Windows, Program Files: leitura) |
| L3 rede | sessão do preview (`webRequest`, todo perfil); AppContainer sem capability de rede; container em rede interna (+ proxy de egresso na F3) | ausência de rede do servidor (BALANCED/PARANOID no MV-1) | `host-job`: rede aberta, declarada |
| L4 credencial | cofre (D9b), ambiente do zero (D9), redação central (REUSA `lib/security/secret-content.ts`) | segredo do ARGON não chega ao filho, preview, agente nem log | `.env` do próprio projeto (dado do usuário); exfiltração em PERMISSIVE |
| L5 projeto | SID, home/temp/cache, container, volume, partição do preview, portas e raiz do jail por projeto | projeto A não lê B (T12, T10) | dois projetos em `host-job` (mesmo token) |
| L6 preview | `WebContentsView`, partição `persist:argon-preview-<id>`, `sandbox`, `contextIsolation`, sem `nodeIntegration`, sem preload, `webSecurity`; `setWindowOpenHandler`→deny; `will-navigate` só às origens dos serviços do projeto; permissões negadas; `will-download` cancelado; `file:` e esquemas próprios bloqueados | página não chama IPC nem abre janela (T14) | conteúdo malicioso dentro da página |
| L7 MCP | servidor MCP externo é processo: `sandbox.run({op:'mcp.server'})`, perfil mínimo BALANCED, sem segredo salvo concessão | contenção igual à de processo | o que o host entrega pelo protocolo; **só decisão até F9** |
| L8 CLI delegado | `sandbox.run({op:'agent.delegated'})`; MV-1: só no host com consentimento registrado e a frase literal "este agente roda com as permissões do seu usuário"; container na F7 (ADR-003 D5) | registro e aviso | **o broker não limita CLI delegado**, nunca |

### D3. Matriz operação × perfil — ADAPTA (Threat Model §5)

| Operação | PARANOID | BALANCED (padrão de projeto criado no ARGON) | PERMISSIVE |
|---|---|---|---|
| ler / escrever texto (broker) | jail + ADR-000 §3 | idem | idem (o jail do broker nunca relaxa) |
| `pkg.install` | `container`, `--ignore-scripts`, só o registro da allowlist, lockfile validado (D5) | `host-appcontainer` com rede só para o gerenciador (F3) | `host-job`, `--ignore-scripts`, lockfile validado |
| script de ciclo de vida | **BLOCKED no MV-1**; allowlist + aprovação literal na F3 | idem | idem |
| `script.build` / `service.dev` | `container`, rede interna, porta publicada só em `127.0.0.1` | `host-appcontainer` sem rede de saída, preview por loopback (depende de N7) | `host-job` |
| `binary.native` (compilado/baixado na instalação) | `container` | **BLOCKED** | `host-job` com consentimento específico |
| `agent.delegated` | F7 | — | `host-job` com consentimento (D9 exceção) |
| rede de saída do servidor | nenhuma (proxy com allowlist na F3) | nenhuma — **divergência do Threat Model §1.1, decisão pendente ADR-000 §9 (i)** | aberta, declarada |

"Binário nativo" = código nativo compilado ou baixado em tempo de instalação, ou executável versionado no
repositório; binário pré-compilado entregue como pacote verificado do lockfile (ex.: `@esbuild/win32-x64`)
não é. Mecanismo da célula ausente → `ISOLATION_UNAVAILABLE`; perfil que proíbe → `BLOCKED_PROFILE`
(ADR-000 §2). Ler e editar texto continuam permitidos. Projeto importado/clonado nasce PARANOID;
criado de template do ARGON nasce BALANCED. Subir de perfil é livre; descer segue D7.

**Consequência para o MV-1** (cortes da F0, ADR-000 §8): BALANCED não executa até a F3; o dev server do
MV-1 roda em PARANOID (se `container` for provado) ou em PERMISSIVE com consentimento; enquanto isso, o
preview estático da base (REUSA `lib/projects/preview.ts`, compilado no `runner` sob Job Object) mostra a
página sem executar scripts do projeto — é o modo fail-closed do Threat Model §5 item 2.

### D4. Fail-closed verificável — NOVO

(1) O roteador só despacha para backend `AVAILABLE` nesta sessão. (2) Backend que falha no meio mata suas
execuções e emite `security.blocked`; nada migra para backend mais fraco. (3) Cada execução registra
perfil, backend e hash do `LayerReport` em `exec_record` (ADR-000 §5.1).

### D5. Política de instalação — ADAPTA (`lib/security/input-validation.ts` valida nomes; `--ignore-scripts` é NOVO para projetos; o CI da base já usa `npm ci --ignore-scripts`)

1. `--ignore-scripts` sempre (npm/pnpm/yarn), sem exceção global.
2. Validação de lockfile **por formato** (corrige DeepSeek O8): `package-lock.json` (`resolved` https em
   host da allowlist + `integrity`); `pnpm-lock.yaml` (`resolution.integrity`; `tarball` só em host da
   allowlist); `yarn.lock` v1 (`resolved` + `integrity`); yarn berry (`resolution` + `checksum`);
   `bun.lock(b)` → BLOCKED no MV-1. Em todos: `git+`, `file:`/`link:` fora do projeto, `http:`, IP
   literal ou sem integridade → `LOCKFILE_REJECTED` com a lista. Mais de um lockfile no diretório →
   `LOCKFILE_REJECTED` (`detail.reason:'AMBIGUOUS'`, ADR-004 D1).
3. Configuração do projeto: **allowlist por gerenciador** (mantém allowlist; a sugestão de trocar por
   denylist foi rejeitada — chave desconhecida nova seria aceita por omissão). npm `.npmrc`: `registry`,
   `@<escopo>:registry`, `save-exact`, `legacy-peer-deps`, `strict-peer-deps`, `engine-strict`, `fund`,
   `audit`, `package-lock`; pnpm (`.npmrc` + `pnpm-workspace.yaml`): `packages`, `catalog`, `catalogs`,
   `node-linker`, `shamefully-hoist`, `public-hoist-pattern`, `auto-install-peers`,
   `strict-peer-dependencies`; yarn `.yarnrc.yml`: `nodeLinker`, `npmRegistryServer` (host da allowlist),
   `enableTelemetry`. Proibido sempre: `yarnPath`, `plugins`, `script-shell`, `node-options`,
   `ignore-scripts`, `onlyBuiltDependencies`, `proxy`/`https-proxy`, `cafile`, `git`. Outra chave →
   `CONFIG_REJECTED` com a chave. O ARGON passa `--userconfig` próprio e o registro por argumento.
4. Scripts de ciclo de vida: no MV-1, listados e **não executados**; allowlist embarcada + aprovação com o
   comando literal na F3.
5. Projeto sem lockfile: instalar exige aprovação "versões não fixadas"; o lockfile gerado passa pela
   regra 2 antes de qualquer execução.
6. Nome de pacote vindo do agente: REUSA a validação de `lib/security/input-validation.ts:45-55`, passado
   como argv.
7. Dependências por backend: ADR-000 §5.3 (`DEPS_STALE`).

### D6. Path jail (M23) — ADAPTA a camada léxica da base; resolução por handle é NOVO

1. **Raiz.** No `project.open`, abre-se a raiz por handle (`CreateFileW`, `FILE_FLAG_BACKUP_SEMANTICS`),
   resolvendo reparse points dos **ancestrais** (escolha do usuário) e guardando `volumeSerial + fileId`
   e o caminho final. A raiz é recusada com `PROJECT_LOCATION_UNSUPPORTED` se: ela ou um ancestral tem tag
   de nuvem (`IO_REPARSE_TAG_CLOUD*`, OneDrive) ou está sob `%OneDrive%`; o volume é de rede; o FS não é
   NTFS/ReFS local. Remédio: copiar o projeto para a pasta padrão `%USERPROFILE%\ArgonProjects`
   (configurável; nunca dentro de pasta sincronizada) — decisão pendente ADR-000 §9 (vi).
2. **Léxica (camada 1, ADAPTA `normalizeProjectPath`):** só caminho relativo, separador `/`, UTF-8 válido,
   NFC; recusa vazio, `.`, `..`, `\`, `:`, `%`, `*?"<>|`, controles e NUL; componente com ponto ou espaço
   final; componente em forma 8.3 (`~` seguido de dígito); componente cuja forma NFKC difere e contém `.`,
   `/` ou `\` (U+FF0E, U+FF0F, U+2215); ≤ 255 UTF-16 por componente, ≤ 32.000 no total. **Muda da base:**
   aceita Unicode (a regra ASCII da base recusaria `ação.tsx`) e tira `.env*`/`.npmrc` da camada léxica
   — eles passam a ser política (ADR-000 §6, R1s), não "caminho inválido". Rejeita, não normaliza.
3. **Nomes:** reservados (`CON PRN AUX NUL COM0-9 LPT0-9 CONIN$ CONOUT$`, com ou sem extensão, também
   com ¹²³) → `PATH_RESERVED_NAME`. Protegidos: `.git/**` (escrita), `.argon-project`, `.argon-tmp-*`,
   `.argon-bak-*` (leitura e escrita) → `PATH_PROTECTED`, comparando o nome longo do handle.
4. **Resolução por componente** relativa ao handle do pai (`NtCreateFile` com `RootDirectory`,
   `FILE_OPEN_REPARSE_POINT`). Regra de reparse point **dentro** da raiz (corrige DeepSeek B1/O7):
   - escrita, criação, exclusão ou renomeação através de qualquer reparse point → `REPARSE_POINT_DENIED`;
   - leitura através de junção ou symlink só sob `node_modules/**`: o link é seguido, e o handle final
     precisa ter caminho final dentro da raiz (pós-condição 5); fora → `REPARSE_POINT_DENIED`. Isso
     mantém legíveis os pacotes de projetos pnpm e workspaces npm/yarn (`node_modules/<pkg>` →
     `node_modules/.pnpm/...` ou → `packages/<pkg>`), sem permitir escrita por eles;
   - fora de `node_modules/**`, qualquer reparse point → `REPARSE_POINT_DENIED`.
   Nenhum caminho absoluto é reconstruído e reaberto; a operação final usa o handle.
5. **Pós-condição:** `GetFinalPathNameByHandleW` do handle final começa com o caminho final da raiz +
   separador (comparação pela tabela de maiúsculas do volume). Falha num caminho que não passou por link
   → `JAIL_ESCAPE_DETECTED`, `security.blocked` e o projeto fecha.
6. **Escrita:** só pelo ADR-000 §3 (não há outro caminho).
7. **Hard links:** leitura de arquivo com `NumberOfLinks > 1` só se todos os nomes estão na raiz ou no
   store declarado do gerenciador (pnpm) → senão `HARDLINK_OUTSIDE_JAIL`. Escrita troca a entrada de
   diretório (§3) e não altera o arquivo externo.
8. **Caminho longo:** tudo por handle; a raiz é aberta com `\\?\`; `LongPathsEnabled=0` não importa.
9. Códigos: `PATH_ESCAPE` com `detail.reason` e `PROJECT_LOCATION_UNSUPPORTED` (ADR-000 §2).

### D7. Perfil do projeto — NOVO (DDL em ADR-000 §5.2)

1. Autoridade: `project_policy` no banco do `core`; arquivo de perfil no projeto é ignorado.
2. Descer de perfil só por ação humana: a janela `shell` pede `policy.requestDowngrade`; o **`main`**
   abre diálogo nativo com o risco em texto claro; para PERMISSIVE o usuário digita o nome do projeto.
   Broker, agente, MCP e CLI não têm ferramenta nem capability para isso (T24).
3. PERMISSIVE expira em 30 dias ou quando `lockfile_sha256`/`manifest_sha256` mudam.
4. Cada revisão grava evento durável `policy.changed` (antes, depois, motivo, hash do texto mostrado) e
   aparece no painel Segurança; o badge do perfil fica no cabeçalho do preview.

### D8. EgressGuard (M25) — NOVO; MV-1 reduzido, completo na F3

- **MV-1:** a sessão do preview só alcança as origens dos serviços do próprio projeto
  (`http://127.0.0.1:<p>` e `http://[::1]:<p>` com `p` do job, conferido por `tcpOwner`); todo o resto
  negado e registrado (`security.blocked{kind:'egress'}` + diagnóstico `network`). Um único despachante
  por evento de `session.webRequest`, compartilhado por guarda, HMR e diagnóstico (DeepSeek O12).
- **F3:** proxy de egresso com resolvedor próprio, checagem de todos os IPs, pin de IP com Host/SNI
  originais (o pin exige proxy: `webRequest` não escolhe o IP), lista negada fixa (`0/8`, `127/8` salvo
  porta própria, `10/8`, `172.16/12`, `192.168/16`, `100.64/10`, `169.254/16`, `fe80::/10`, `fc00::/7`,
  mapeados `::ffff:`, multicast, `168.63.129.16`, `fd00:ec2::254`, nomes de metadados), portas 80/443,
  allowlist por projeto em `project_policy.egress_allowlist_json`, alterada só pelo usuário.

### D9. Ambiente do processo filho — NOVO

Construído do zero. Chaves: `PATH` (toolchain + `System32`), `SystemRoot`, `windir`, `ComSpec`,
`PATHEXT`, `OS`, `NUMBER_OF_PROCESSORS`, `PROCESSOR_ARCHITECTURE`, `LANG`, `TEMP`/`TMP` (temp do
sandbox), `USERPROFILE`/`HOME`/`APPDATA`/`LOCALAPPDATA` (home do sandbox do projeto), `NODE_ENV`,
`BROWSER=none`, `npm_config_cache`, `npm_config_userconfig`, `HTTP(S)_PROXY` (PARANOID, F3) e as chaves
não secretas do manifesto (ADR-004). **Não há `HOST` global** (corrige DeepSeek O5): host e porta vão
pelo argv do adapter (ADR-004 D3.2); `PORT`/`HOST` por ambiente só quando o adapter declara esse modo.
Bind por backend: host = `127.0.0.1`; container = `0.0.0.0` **dentro** do container, publicado só em
`127.0.0.1:<p>` do host.

**Exceção única — `agent.delegated` no host com consentimento** (corrige Codex B5): `USERPROFILE`,
`HOME`, `APPDATA` e `LOCALAPPDATA` recebem os valores **reais** do usuário, porque o CLI precisa do login
que o próprio usuário fez nele (ADR-003 D11 proíbe copiar credencial). O resto da allowlist vale; nenhum
segredo do cofre entra (salvo a chave do modo API-key por concessão); `PATH` real do usuário para achar
o binário dele. Isto **não** é isolamento: com consentimento no host, o CLI já tem as permissões do
usuário (L8) — um teste de "não acessa outros arquivos pessoais" é impossível por definição e não é
prometido. Contenção real só em container (F7).

Segredo do cofre só entra por `secrets: SecretGrantId[]`, concessão do usuário por projeto e chave.

### D9b. Cofre (M17) — ADAPTA `lib/settings/store.ts`

REUSA o esquema AES-256-GCM com AAD dono/provedor/versão e a chave presa ao destino; SUBSTITUI a custódia
da chave-mestra: o arquivo `credentials.key` (`0o600`, que não vira ACL no Windows — N5) dá lugar a
`safeStorage` (DPAPI) no `main`. O ciphertext fica no banco do `core`; só o `main` decifra. Operações:
`put`, `lease(ref, purpose, ttlMs)`, `rotate`, `revoke`, `listSecrets` (metadados), `redact` (REUSA
`lib/security/secret-content.ts` + valores ativos do cofre). `safeStorage.isEncryptionAvailable()`
falso → cofre indisponível, nada gravado em claro. Limite declarado (Codex, obs.): DPAPI protege em
repouso contra outro usuário e cópia do disco; malware rodando como o próprio usuário pode pedir a
decifração — fora do modelo de ameaça do MV-1, registrado.

### D10. API `sandbox.run` / `sandbox.check` — NOVO

```ts
type Profile = 'PARANOID' | 'BALANCED' | 'PERMISSIVE';
type Backend = 'container' | 'wsl-distro' | 'host-appcontainer' | 'host-job';
type ExecOp = 'pkg.install' | 'script.build' | 'service.dev' | 'binary.native'
            | 'mcp.server' | 'agent.delegated' | 'preview.compile';
interface RunSpec {
  projectId: ProjectId; op: ExecOp; startedBy: 'agent' | 'user' | 'supervisor';
  toolCallId?: string; taskId?: string;
  argv: readonly [string, ...string[]];           // nunca string de shell
  cwd: JailRelPath; env?: Readonly<Record<string, string>>;   // D9
  secrets?: readonly SecretGrantId[];
  limits?: Partial<{ memoryMB: number; cpuPercent: number; maxProcs: number; wallMs: number }>;
  network?: { mode: 'none' } | { mode: 'allowlist'; policyRev: number };
  listen?: { count: number };                      // portas a alocar (ADR-004)
  approvalId?: ApprovalId; signal?: AbortSignal;
}
interface SandboxHandle {
  readonly runId: RunId;                            // = exec_record.run_id (ADR-000 §5.1)
  readonly profile: Profile; readonly backend: Backend; readonly layers: LayerReport;
  readonly ports: readonly number[];
  readonly stdout: AsyncIterable<RedactedChunk>; readonly stderr: AsyncIterable<RedactedChunk>;
  readonly exit: Promise<{ code: number | null; reason: 'exit'|'killed'|'limit'|'backend_lost' }>;
  owns(addr: { family: 4 | 6; port: number }): Promise<boolean>;   // tcpOwner ∩ PIDs do job
  setCpuCap(percent: number): Promise<void>;
  kill(reason: string): Promise<void>;              // árvore inteira, idempotente
}
type RunResult = { ok: true; handle: SandboxHandle } | { ok: false; error: ArgonError /* ADR-000 §2 */ };
declare function run(spec: RunSpec): Promise<RunResult>;
declare function check(projectId: ProjectId, op: ExecOp):
  { ok: true; backend: Backend } | { ok: false; error: ArgonError };
```

Chamadores: dispatcher (via `runner`), supervisor de preview e, para `agent.delegated`, o
`runtime.cli_spawn` do `agent-host` mediado pelo `core` (ADR-003 D5). Renderer não tem capability.

### D11. BLOCKED + configuração assistida — NOVO

`remedy` = passo de assistente `detectar → explicar → instruir → reverificar`. Nunca eleva nem instala
sozinho. Opções: subir para PARANOID quando o backend existe; PERMISSIVE pelo fluxo D7.2; manter o
preview estático (D3).

### D12. Autoteste de backend — NOVO

Versão reduzida do F0.5 (N1, N2, N5, N6, N7 conforme o backend), ≤ 10 s, na abertura do app, antes do 1º
`run` da sessão e após erro de backend (o de 30 em 30 min foi cortado para a F3, ADR-000 §8).

### D13. O que esta máquina sustenta hoje

Comprovado: nenhum perfil de execução (só leitura e edição de texto, que não executam). Candidatos:
PERMISSIVE via `host-job` (F0.5 completo); PARANOID via `container` (depende de ADR-000 §9 iv);
BALANCED via AppContainer (sonda; provável falha do N7 sem isenção de loopback).

## Alternativas consideradas

| Alternativa | Por que foi rejeitada |
|---|---|
| Job Object como sandbox de BALANCED | só cobre L1 |
| Token restrito de integridade Baixa | não impede leitura de `%USERPROFILE%\.ssh` |
| Filtros WFP por processo | exigem elevação permanente |
| Distro WSL do usuário | monta todos os discos em rw e tem interop |
| `npm install` com scripts e aviso | causa de T5 (padrão do Open Lovable `main`) |
| Jail por `realpath` + prefixo | TOCTOU e prefixo confundível (B3) |
| Recusar todo reparse point, inclusive leitura em `node_modules` | inutiliza projetos pnpm e workspaces (DeepSeek B1/O7) |
| Seguir links internos também para escrita | a escrita por link é o vetor de T2/T3; o agente não precisa escrever em `node_modules` |
| Denylist de chaves de configuração | chave nova perigosa passaria por omissão |
| Instalar `node_modules` do container na pasta do projeto | binários Linux quebram o host ao trocar de perfil (DeepSeek O9) |
| Perfil gravado no projeto | o projeto se autoconcederia permissão |

## Consequências

- Addon nativo (N-API, Rust) para jail, escrita atômica, Job Object, AppContainer e tabela TCP; o P0 da
  F0 é o embrião; revisão de segurança obrigatória.
- BALANCED não executa no MV-1; o leigo vê preview estático e, para rodar o dev server, escolhe entre
  PARANOID (se provado) ou consentir PERMISSIVE.
- PARANOID depende do Docker Desktop (licença empresarial: ADR-000 §9 viii) e de volumes nomeados.
- Projetos em pasta do OneDrive não abrem no MV-1 (ADR-000 §9 vi).

## Requisitos e ameaças

S03, S05, S29, F-PRJ-07, F-AGT-03, F-SET-02, F-CHT-05, F-PRV-07; ameaças T1–T6, T8–T12, T14, T16,
T18, T19 (pré-validação do lockfile), T24 — testes e fases em ADR-000 §10 (T19 parcial até F12; T9 sem
cobertura até F3; T16 sem teste até F3; L7/T17 só decisão até F9).

## Spikes

F0.3 (ADR-000 §7.3) e F0.5 (§7.5). F0.2 usa o backend que F0.5 aprovar.

## Em aberto

ADR-000 §9: (i) BALANCED sem rede, (iv) engines, (vi) OneDrive, (viii) licença Docker; pendências com
dono: allowlist de scripts (F3), AppContainer completo (F3), escopo macOS/Linux (antes de F12). Risco:
kernel compartilhado entre distros WSL e a VM do Docker Desktop (declarado na UI do PARANOID e no
`LayerReport`, junto com: daemon privilegiado, volumes montados).

## Reversibilidade

Média. `sandbox.run`/`check` e a matriz D3 são estáveis; trocar backend não muda chamador. Relaxar D5,
D6 ou D7 é mudança de segurança e exige novo ADR com revisão independente.
