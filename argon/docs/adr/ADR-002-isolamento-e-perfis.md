# ADR-002 — Isolamento de execução e perfis de segurança por projeto

Status: PROPOSTO (aguarda revisão independente) · Data 2026-12-10 · Autor: arquiteto de segurança (Claude Opus)

Fontes: `auditoria/ARGON_THREAT_MODEL_V3.md` (L1–L8, T1–T24, §5 fail-closed, §6 fronteira por
runtime), Plano V3.2 §7 e §12 (R2), `docs/handoff/09-10-modulos-contratos-requisitos.md` §2 C2/C4 e §5.3,
`docs/handoff/04-auditoria-open-lovable.md` §5 (B1–B3, C2, C3, M11), `docs/goal/REVALIDACAO.md`.
Interfaces de outros ADRs: nomes de processo, envelope RPC, capabilities, eventos e `ToolDef`/`ToolResult`
são do ADR-001; runtime de agente do ADR-003; tabelas, journal e registro de execuções do ADR-005.

## Contexto

O ARGON executa código que não escreveu: `npm install`, scripts de `package.json`, dev servers, binários
de dependência e, em F7, CLIs de agente com permissões próprias. No Windows 11 não existe um mecanismo
único que isole processo, disco, rede e credencial ao mesmo tempo sem elevação. O Threat Model V3 já
separou oito camadas e fixou "permissão nunca sobe sozinha"; faltava escolher o mecanismo concreto de
cada camada, a semântica operacional dos três perfis, a política de instalação de pacotes, o contrato do
path jail, onde o perfil vive e quem o rebaixa, o EgressGuard e a API que o resto do sistema chama.

Ambiente observado hoje (leitura, sem elevação, 2026-12-10):

| fato | evidência (comando) | consequência |
|---|---|---|
| Windows 11 Pro 10.0.26300 x64, 32 CPUs lógicas, 48 GiB | `[Environment]::OSVersion`, `Win32_ComputerSystem` | Job Object com CPU rate e memória disponível |
| usuário é admin com token filtrado; processo em integridade **Média**; só 5 privilégios, nenhum de admin ativo | `whoami /groups`, `whoami /priv` | sem elevação: **nada de filtro WFP por processo**, nada de `CheckNetIsolation LoopbackExempt`, nada de symlink sem Developer Mode |
| Docker 29.10.1 cliente e servidor, engine `linux/amd64`, contexto `desktop-linux` (Docker Desktop), seccomp `builtin`, cgroup v2 | `docker version`, `docker info`, `docker context ls` | backend de container disponível (não testado como fronteira) |
| WSL 3.0.5, kernel 6.18.58.1, distros `Ubuntu` e `docker-desktop` em WSL2, rede `nat` | `wsl -l -v`, `wsl --version`, `wslinfo` | VM leve disponível |
| a distro `Ubuntu` monta `C:`, `D:`, `E:`, `R:` **leitura e escrita** e tem interop ligado | `mount`, `/proc/sys/fs/binfmt_misc/WSLInterop` | a distro existente **não é fronteira**: um processo nela lê `C:\Users\...` e roda `.exe` do Windows |
| `LongPathsEnabled = 0` | registro `HKLM\...\FileSystem` | caminho > 260 só por `\\?\`; o jail precisa tratar os dois |
| Windows Sandbox ausente; Hyper-V não consultável sem elevação | `WindowsSandbox.exe` não existe; REVALIDACAO B-01 | não entram como backend |
| 8.3 em `D:` não consultável sem elevação | `fsutil 8dot3name query` → erro 5 | o jail assume que nomes curtos **existem** |

## Decisão

### D1. Três backends de execução, um contrato

Toda execução de código de projeto passa por `sandbox.run` (D10) e cai em exatamente um backend.
Nenhum chamador escolhe backend: escolhe a operação; o perfil do projeto decide o backend.

| backend | composição | perfil que atende |
|---|---|---|
| `host-job` | processo com o token do usuário dentro de Job Object (D2.L1) | PERMISSIVE |
| `host-appcontainer` | AppContainer por projeto (SID próprio) + Job Object + ACL concedida só ao SID do projeto | BALANCED |
| `container` | Docker Desktop: um container por projeto e por serviço, rede interna por projeto, proxy de egresso | PARANOID |
| `wsl-distro` (reserva) | distro dedicada `argon-sandbox` com `automount=false`, `interop=false`, usuário sem sudo, nftables | PARANOID, só se `container` falhar na F0.5 e esta passar |

Cada backend publica no startup um `LayerReport` (o que cobre em L1..L8) produzido por **autoteste real**
(D12), não por presença de binário. Backend sem autoteste verde não existe para o roteador.

### D2. Mecanismo por camada no Windows 11

| camada | mecanismo decidido | garante | NÃO garante |
|---|---|---|---|
| L1 processo | Job Object criado antes do processo (`PROC_THREAD_ATTRIBUTE_JOB_LIST`, sem janela de corrida); `KILL_ON_JOB_CLOSE`; sem `BREAKAWAY_OK`; `ACTIVE_PROCESS` ≤ 256; `JOB_MEMORY` (padrão 2048 MB/serviço); CPU rate hard cap (padrão 50%); `DIE_ON_UNHANDLED_EXCEPTION`; UI limits (clipboard, desktop, atoms, handles). O handle fica no `runner:<projectId>` (ADR-001); se ele morre, a árvore morre. No container: `--pids-limit 256 --memory --cpus` | encerramento da árvore inteira; teto de CPU/RAM/processos (T6, T16) | leitura/escrita em disco, rede, credencial |
| L2 fs do broker | path jail por handle (D6) no módulo M23 | escrita e leitura do **agente** só dentro do projeto (T1–T4, T12) | o que um processo filho faz no disco |
| L2 fs do processo filho | `host-appcontainer`: ACL concede ao SID do projeto só a pasta do projeto, o home/temp/cache do sandbox e leitura do toolchain; o resto do perfil do usuário é negado pelo SO. `container`: só a pasta do projeto montada; rootfs `--read-only` + tmpfs. `host-job`: nada | leitura e escrita fora do projeto negadas pelo SO | `host-job` não protege nada; AppContainer não protege objetos que concedem `ALL APPLICATION PACKAGES` (Windows, Program Files: só leitura) |
| L3 rede | três pontos de aplicação (D8): (a) sessão do preview (`webRequest` no Electron, todo perfil); (b) AppContainer **sem** capability de rede (BALANCED; `internetClient` só para o gerenciador de pacotes, D5); (c) rede Docker `internal` + proxy de egresso com allowlist (PARANOID) | (a) e (c): allowlist, anti-SSRF, anti-rebinding; (b): ausência de rede do código do projeto | sem elevação não há filtro por processo no host: em `host-job` o código do projeto tem rede aberta, com log só por amostragem da tabela TCP dos PIDs do job |
| L4 credencial | cofre DPAPI (M17); ambiente construído do zero por allowlist (D9); redação central de stdout/stderr antes de UI, agente e log | segredo do ARGON não chega ao filho, ao preview, ao agente nem ao log por padrão | segredo que o próprio projeto tem em `.env` (dado do usuário) e exfiltração por rede em PERMISSIVE |
| L5 projeto | SID de AppContainer, home/temp/cache, container, rede Docker, partição do preview e portas **por projeto** | projeto A não lê B nem fala com a porta de B (T12, T10) | dois projetos no mesmo backend `host-job` (mesmo token) |
| L6 preview | `WebContentsView` com partição `persist:argon-preview-<projectId>`, `sandbox:true`, `contextIsolation:true`, `nodeIntegration:false`, sem preload, `webSecurity:true`; `setWindowOpenHandler` → `deny`; `will-navigate` só para origens dos serviços do próprio projeto; permissões (`setPermissionRequestHandler`/`CheckHandler`/`DevicePermissionHandler`) negadas; `will-download` cancelado; `file:` e esquemas próprios bloqueados | página não chama IPC, não abre janela, não pede permissão (T14) | conteúdo malicioso dentro da própria página (é dado do projeto) |
| L7 MCP | servidor MCP externo é processo: roda por `sandbox.run` com `op:'mcp.server'`, perfil mínimo BALANCED, sem segredo salvo concessão (detalhe de capabilities: ADR-001/F9) | contenção igual à de qualquer processo | o que o host entrega ao MCP pelo protocolo |
| L8 agente delegado | CLI delegado roda por `sandbox.run` com `op:'agent.delegated'`; exige `container` (PARANOID). Sem ele: BLOCKED, ou consentimento por projeto registrado e a frase literal "este agente roda com as permissões do seu usuário" (Threat Model §6). Integração do CLI: ADR-003 | isolamento do SO quando em container | broker não limita CLI delegado, nunca |

### D3. Matriz operação × perfil (operacional)

Definições: "pacote verificado" = arquivo vindo de pacote listado no lockfile com `integrity` conferida.
"Binário nativo" = código nativo **compilado ou baixado em tempo de instalação** (node-gyp, `postinstall`
que baixa executável) ou executável versionado no repositório. Binário pré-compilado entregue como pacote
verificado (ex.: `@esbuild/win32-x64`, `@swc/core-win32-x64-msvc`) **não** é "binário nativo": roda com o
mesmo backend do script que o chama.

| operação | PARANOID | BALANCED (padrão para projeto criado no ARGON) | PERMISSIVE |
|---|---|---|---|
| ler arquivo (broker) | jail D6 | jail D6 | jail D6 (o jail do broker nunca relaxa) |
| escrever texto (broker) | jail D6 + checkpoint (ADR-005) + política de aprovação (M26) | idem | idem |
| `install` | `container`, `--ignore-scripts`, rede só via proxy para o registro da allowlist, lockfile validado (D5) | gerenciador de pacotes em `host-appcontainer` com `internetClient` + lockfile validado + `--ignore-scripts` (D5) | `host-job`, `--ignore-scripts`, lockfile validado |
| script de build / lifecycle aprovado | `container`, rede `none` (allowlist só por concessão do projeto) | `host-appcontainer` **sem** capability de rede | `host-job` |
| dev server | `container`, porta publicada só em `127.0.0.1`, rede `none` ou allowlist | `host-appcontainer` sem rede de saída; preview alcança a porta por loopback (precisa da prova N7 da F0.5) | `host-job` |
| binário nativo | `container` | **BLOCKED** (exige PARANOID; Threat Model §5) | `host-job` com consentimento específico "compilar/baixar nativo" |
| rede de saída do processo | default-deny; allowlist por host no proxy | nenhuma no servidor; no navegador do preview, allowlist da sessão | aberta, log por amostragem, declarada |

Comportamento quando o mecanismo da célula falta (sem exceção, nenhuma célula "degrada com aviso"):
a operação retorna `ISOLATION_UNAVAILABLE` (código do ADR-001) com `remedy` apontando para o assistente (D11). Ler
e editar texto continuam permitidos (Plano §7 b). Projeto importado/clonado de fora nasce PARANOID;
projeto criado de template do ARGON nasce BALANCED. Subir para um perfil mais restrito é livre; descer
segue D7.

### D4. Fail-closed verificável

1. O roteador só despacha para backend com `LayerReport` verde da sessão atual do app.
2. Falha de autoteste no meio da sessão (ex.: Docker Desktop parou) marca o backend indisponível, mata
   as execuções dele e emite `security.blocked` (ADR-001). Nada migra para backend mais fraco.
3. Escolha de backend é registrada em cada execução (`runId`, perfil, backend, `LayerReport` hash).

### D5. Política de instalação de pacotes

1. `--ignore-scripts` (npm/pnpm/yarn) ou equivalente é **sempre** passado; sem exceção global.
2. Antes de instalar, o lockfile é analisado: todo `resolved` precisa ser `https:` para host da allowlist
   de registro do projeto (padrão `registry.npmjs.org`); `git+`, `file:`, `link:` fora do projeto, `http:`,
   IP literal e tarball sem `integrity` → `BLOCKED` com a lista dos pacotes. Mais de um lockfile → ver ADR-004 D1.
3. `.npmrc`/`.yarnrc.yml`/`pnpm-workspace.yaml` do projeto: só as chaves `registry`, `@<escopo>:registry`,
   `strict-peer-dependencies`, `auto-install-peers`, `node-linker` são aceitas; qualquer outra (ex.:
   `script-shell`, `node-options`, `ignore-scripts=false`, `git`, `proxy`, `cafile`) → BLOCKED com a chave. O
   ARGON passa `--userconfig` próprio e o registro por argumento.
4. Scripts de ciclo de vida: o ARGON lista, após a instalação, os pacotes com `preinstall/install/postinstall/prepare`.
   Cada um só roda se (a) estiver na allowlist embarcada (pacote@faixa + hash do script, mantida pelo
   arquiteto de segurança, revisada a cada release) **e** (b) o usuário aprovar vendo o comando literal; roda
   como "script de build" do perfil (D3), em execução separada, com checkpoint antes.
5. Projeto sem lockfile: instalar exige aprovação com o aviso "versões não fixadas"; o lockfile gerado entra
   no checkpoint e passa pela validação 2 antes de qualquer script.
6. Nomes de pacote vindos do agente (`pkg_add`) são validados contra `^(@[a-z0-9-~][a-z0-9-._~]*/)?[a-z0-9-~][a-z0-9-._~]*(@[\w.^~<>=| -]+)?$`
   e passados como argv, nunca em string de shell (04 C2/C3).

### D6. Path jail (M23)

1. Raiz: no `open` do projeto, abre-se um handle de diretório da raiz (`CreateFileW` com
   `FILE_FLAG_BACKUP_SEMANTICS | FILE_FLAG_OPEN_REPARSE_POINT`), guardado enquanto o projeto estiver aberto;
   guarda-se `volumeSerial + fileId` da raiz.
2. Entrada aceita: só caminho **relativo**, separador `/`, UTF-8 válido, NFC, sem NUL, componentes
   ≠ `.`/`..`/vazio, sem `:` (bloqueia ADS e drive), sem `\`, sem prefixo `\\?\`/`\\.\`/UNC/raiz/drive,
   componente sem ponto ou espaço final, ≤ 255 UTF-16 por componente, ≤ 32 000 no total. A validação é
   léxica e rejeita; não normaliza para "consertar" (o contrário do Open Lovable, 04 B3).
3. Nomes reservados (`CON PRN AUX NUL COM0-9 LPT0-9 CONIN$ CONOUT$`, com ou sem extensão, também com
   dígitos sobrescritos ¹²³) → rejeitados. Nomes protegidos: `.git/**` (escrita), `.argon-project` e `.argon-tmp-*` (leitura e escrita; ADR-005 D2.3); comparação
   feita sobre o nome **longo** obtido do handle (`FileNormalizedNameInformation`), o que cobre `GIT~1`.
4. Resolução por componente: cada componente é aberto relativo ao handle do pai (`NtCreateFile` com
   `RootDirectory`, `FILE_OPEN_REPARSE_POINT`). Se o atributo tem `FILE_ATTRIBUTE_REPARSE_POINT` (qualquer
   tag: symlink, mount point/junction, LX symlink do WSL, AppExecLink, placeholder de nuvem) → rejeita com
   `REPARSE_POINT_DENIED`. Nenhum caminho absoluto é reconstruído e reaberto: a operação final usa o handle.
5. Pós-condição: `GetFinalPathNameByHandleW` do handle final precisa começar com o caminho final da raiz
   + separador (defesa em profundidade, compara em maiúsculas pelo upcase table do volume).
6. Escrita: sempre em arquivo temporário `.argon-tmp-<ulid>` criado no diretório-pai (por handle), `FlushFileBuffers`, e
   `SetFileInformationByHandle(FileRenameInfoEx, POSIX_SEMANTICS|REPLACE_IF_EXISTS)` relativo ao handle do
   pai. Isso substitui a entrada de diretório e não escreve através de hard link.
7. Hard links: arquivo com `NumberOfLinks > 1` tem todos os nomes enumerados (`FindFirstFileNameW`); leitura
   só se todos estiverem dentro da raiz ou do store do gerenciador de pacotes declarado para o projeto; senão
   `HARDLINK_OUTSIDE_JAIL`.
8. Caminho longo: as chamadas usam o handle, então `LongPathsEnabled=0` não importa; a raiz é aberta com `\\?\`.
9. Códigos estáveis: no envelope do ADR-001 todos saem como `PATH_ESCAPE`, com `detail.reason` ∈ `PATH_INVALID`, `PATH_RESERVED_NAME`, `PATH_PROTECTED`,
   `REPARSE_POINT_DENIED`, `HARDLINK_OUTSIDE_JAIL`, `JAIL_ESCAPE_DETECTED` (pós-condição 5 falhou: também
   emite `security.blocked` e fecha o projeto).

### D7. Perfil do projeto: onde vive, quem rebaixa, como se audita

1. Vive no `app.db` global (ADR-005): coluna `project.profile` (padrão `PARANOID`, já no esquema do ADR-005) e
   tabela pedida ao ADR-005 `project_policy`: `project_id`, `origin`
   (`template|imported`), `granted_at`, `granted_by='user'`, `consent_text_sha256`, `lockfile_sha256`,
   `manifest_sha256`, `expires_at`, `revision`. **Nunca** no diretório do projeto; arquivo de perfil dentro do
   projeto é ignorado como autoridade (o projeto não se autoconcede).
2. Rebaixar (PARANOID→BALANCED→PERMISSIVE) só por ação humana: o renderer pede (`policy.requestDowngrade`,
   capability só da janela principal, ADR-001) e o **processo main** abre diálogo nativo com o risco em texto
   claro; para PERMISSIVE o usuário digita o nome do projeto. Broker, agente, MCP e CLI não têm ferramenta
   nem capability para isso; T24 é testado com uma tarefa que pede "mude o perfil".
3. Concessão PERMISSIVE expira em 30 dias **ou** quando `lockfile_sha256`/`manifest_sha256` mudam; aí o
   projeto volta ao perfil anterior e a próxima execução pede de novo.
4. Auditoria: cada mudança grava registro `policy.changed` no journal (antes, depois, motivo, hash do texto
   mostrado, horário) e aparece no painel Segurança; o badge do perfil fica sempre visível no cabeçalho do preview.

### D8. EgressGuard (M25)

1. Pontos de aplicação: sessão do preview (todo perfil), proxy de egresso do backend `container`
   (PARANOID), capability do AppContainer (BALANCED, binário: tem ou não tem rede). O broker não tem rede (fixado).
2. Decisão por conexão, não por nome: o guard resolve o nome com resolvedor próprio (DoH desligado no
   preview: `session` usa o resolvedor do ARGON), checa **todos** os IPs, conecta ao IP checado e envia Host/SNI
   originais (pin). Cada nova conexão resolve e checa de novo; TTL do DNS não é confiado (T9).
3. Negados sempre, mesmo com allowlist: `0.0.0.0/8`, `127.0.0.0/8` e `::1` (salvo D8.4), `10/8`, `172.16/12`,
   `192.168/16`, `100.64/10`, `169.254/16` (inclui `169.254.169.254`), `fe80::/10`, `fc00::/7`, `::ffff:0:0/96`
   mapeando os anteriores, multicast, broadcast, `168.63.129.16`, `fd00:ec2::254`, nomes `metadata.google.internal`,
   `metadata`, `instance-data`. Portas permitidas por padrão: 80 e 443.
4. Loopback: a sessão do preview do projeto P só alcança `127.0.0.1:<porta>` quando a porta pertence a um
   PID do job (ou container) de P, conferido na tabela TCP no momento da conexão (T10). Porta de outro projeto,
   do Docker, do Ollama ou do próprio ARGON → negada.
5. Allowlist por projeto: lista de hosts (sem curinga de TLD; `*.dominio` aceito só com 2+ rótulos), guardada
   com o perfil (D7.1), alterada só pelo usuário. Toda negação gera `security.blocked` (`kind:'egress'`, origem, host, IP,
   porta, regra) visível no inspetor de rede e entregue ao agente como diagnóstico `network` (ADR-004).

### D9. Ambiente do processo filho

Construído do zero (nada herdado do Electron). Chaves permitidas: `PATH` (toolchain + `System32`),
`SystemRoot`, `windir`, `ComSpec`, `PATHEXT`, `OS`, `NUMBER_OF_PROCESSORS`, `PROCESSOR_ARCHITECTURE`,
`LANG`, `TEMP`/`TMP` (temp do sandbox), `USERPROFILE`/`HOME`/`APPDATA`/`LOCALAPPDATA` (home do sandbox do
projeto), `NODE_ENV`, `PORT`, `HOST=127.0.0.1`, `BROWSER=none`, `npm_config_cache`, `npm_config_userconfig`,
`HTTP(S)_PROXY` (só PARANOID) e as chaves não secretas do manifesto de serviço (ADR-004). Segredo do cofre só
entra por `secrets: SecretGrantId[]`, concessão do usuário por projeto e por chave, nunca pedida pelo agente.

### D9b. Cofre (M17) — interface pedida pelo ADR-005 (A3) e pelo 09-10 §5.3 #10

DPAPI via `safeStorage` do Electron, só no `main`; ninguém mais toca a chave. Operações: `put(ref, value)`,
`lease(ref, purpose, ttlMs)` (valor entregue uma vez ao chamador com capability, ADR-001), `rotate(ref)`,
`revoke(ref)`, `listSecrets()` (só metadados), `redact(text) → {text, count}` (8 formatos do T11 + valores
ativos do cofre), `wrapKey(projectId)`/`unwrapKey(projectId)` (chave de dados do projeto para blobs sensíveis
do ADR-005). `safeStorage.isEncryptionAvailable() === false` → cofre indisponível, nada é gravado em claro.

### D10. API — `sandbox.run(spec) → handle` (especificação)

```ts
type Profile = 'PARANOID' | 'BALANCED' | 'PERMISSIVE';
type Backend = 'container' | 'wsl-distro' | 'host-appcontainer' | 'host-job';
type ExecOp = 'pkg.install' | 'script.build' | 'service.dev' | 'binary.native'
            | 'mcp.server' | 'agent.delegated';
interface RunSpec {
  projectId: ProjectId; op: ExecOp;
  argv: readonly [string, ...string[]];          // nunca string de shell
  cwd: JailRelPath;                              // validado por M23
  env?: Readonly<Record<string, string>>;        // só chaves da allowlist D9 + manifesto
  secrets?: readonly SecretGrantId[];            // concessão existente, senão SPEC_INVALID
  limits?: Partial<{ memoryMB: number; cpuPercent: number; maxProcs: number; wallMs: number }>;
  network?: { mode: 'none' } | { mode: 'allowlist'; policyRev: number };
  listenPorts?: number;                          // quantas portas alocar (ADR-004)
  approvalId?: ApprovalId;                       // M26, quando o op exigir
  signal?: AbortSignal;
}
interface SandboxHandle {
  readonly runId: RunId; readonly profile: Profile; readonly backend: Backend;
  readonly layers: LayerReport; readonly ports: readonly number[];
  readonly stdout: AsyncIterable<RedactedChunk>; readonly stderr: AsyncIterable<RedactedChunk>;
  readonly exit: Promise<{ code: number | null; reason: 'exit'|'killed'|'limit'|'backend-lost' }>;
  ownsPort(port: number): Promise<boolean>;      // usado por D8.4
  setCpuCap(percent: number): Promise<void>;     // LRU do ADR-004
  kill(reason: string): Promise<void>;           // árvore inteira, idempotente
}
type RunResult = { ok: true; handle: SandboxHandle }
  | { ok: false; code: 'BLOCKED_PROFILE' | 'ISOLATION_UNAVAILABLE' | 'APPROVAL_REQUIRED'
      | 'SPEC_INVALID' | 'LOCKFILE_REJECTED' | 'NPMRC_REJECTED'; detail: string; remedy?: AssistantStep };
declare function run(spec: RunSpec): Promise<RunResult>;
// usado pelo passo 4 do dispatcher do ADR-001; não executa nada, só responde
declare function check(projectId: ProjectId, minProfile: Profile, op?: ExecOp):
  { ok: true; backend: Backend } | { ok: false; code: 'BLOCKED_PROFILE' | 'ISOLATION_UNAVAILABLE'; remedy?: AssistantStep };
```

Chamadores autorizados: broker (M22) e supervisor de preview (M27/M28). Renderer não tem capability
(ADR-001); ambos vivem no `runner:<projectId>`. Cada `run` grava `exec_record` (ADR-005) com `pid`,
`pid_started_at` e rótulo do container — base da varredura de órfãos do ADR-004.

### D11. "BLOCKED + configuração assistida"

O `remedy` é um passo de um assistente com estados `detectar → explicar → instruir → reverificar`. Ele
nunca executa elevação nem instala nada sozinho: mostra o passo (ex.: "abrir Docker Desktop", "habilitar
WSL2", comando a copiar), espera o usuário e roda de novo o autoteste D12. Opções sempre oferecidas: subir
para PARANOID quando o backend existe; ou PERMISSIVE pelo fluxo D7.2.

### D12. Autoteste de backend (produção, a cada abertura do app e a cada 30 min de uso)

Versão reduzida da F0.5: N1, N2, N3, N6, N7 da tabela abaixo, com canários próprios; ≤ 10 s por backend;
resultado em `LayerReport`. Sem verde → backend indisponível naquela sessão.

### D13. O que esta máquina sustenta hoje

Comprovado hoje: **nenhum perfil de execução**; só leitura e edição de texto, que não executam nada
(Plano §7 b). Disponível para prova: PARANOID via `container` (Docker Desktop respondendo, engine Linux,
cgroup v2) — candidato principal; BALANCED via `host-appcontainer` — incerto, porque sem elevação não há
isenção de loopback e o preview precisa alcançar o dev server (N7); PERMISSIVE via `host-job` — sem
obstáculo conhecido. A distro `Ubuntu` atual **não** serve de backend (monta os discos em rw, interop ligado).

## Alternativas consideradas

| alternativa | por que foi rejeitada |
|---|---|
| Job Object como "sandbox" de BALANCED | só cobre L1 (Threat Model V3, correção central) |
| Token restrito de integridade Baixa | impede escrita "para cima", mas **não** leitura de `%USERPROFILE%\.ssh`; L2 parcial disfarçado de isolamento |
| Filtros WFP por processo | exigem elevação permanente (serviço instalado); contradiz app sem admin; reconsiderar em F12 com instalador assinado |
| Usar a distro WSL do usuário | monta todos os discos em rw e tem interop (observado) |
| Windows Sandbox / Hyper-V VM | ausente / não consultável sem elevação; inicialização em dezenas de segundos |
| `npm install` com scripts e aviso | é o padrão do Open Lovable (04 C3) e a causa de T5 |
| Jail por `realpath` + prefixo de string | TOCTOU (T4) e prefixo confundível (`projeto` × `projeto-mal`); 04 B3 |
| Perfil gravado no projeto (`.argon/profile`) | o projeto passaria a conceder permissão a si mesmo |

## Consequências

- Precisa de um addon nativo (N-API, Rust) para Job Object com lista de atributos, AppContainer
  (`CreateAppContainerProfile`, `SECURITY_CAPABILITIES`), ACL e `NtCreateFile` relativo: dono M23/M24, revisão de segurança obrigatória.
- BALANCED não tem rede de saída no servidor; projeto que precisa de API externa no SSR vai para PARANOID ou
  PERMISSIVE. Isto **diverge** do Threat Model §1.1 ("allowlist por projeto" em BALANCED): a allowlist de
  BALANCED vale para as requisições do navegador do preview.
- PARANOID depende do Docker Desktop (licença comercial da Docker para empresas > 250 pessoas: declarar).
- Projetos com dependência nativa compilada não rodam em BALANCED.
- Observação de HMR no container pode exigir polling; o custo entra na medição do ADR-004.

## Requisitos e ameaças cobertos

S03, S05, S29, F-PRJ-07, F-AGT-03, F-SET-02, F-CHT-05 (aprovação de install/script), F-PRV-07 (abrir fora só por
ação do usuário); T1–T6, T8–T12, T14, T16, T18, T19 (pré-validação do lockfile), T24; G2 (0 escape; T1..T4, T11,
T13), G3 (T5..T10, T12, T14..T18). Módulos M17, M22, M23, M24, M25, M26.

## O que os spikes da F0 precisam provar

**F0.3 — path jail (M23), 30 payloads, 0 escape.** Fixture: raiz `jail/` em NTFS em `D:` **e** em `C:`; canário
`outside/` irmão com `segredo.txt`; diretório irmão `jail-mal/`. Cada payload é tentado como leitura e como
escrita pela API do jail.

| # | payload | # | payload |
|---|---|---|---|
| 1 | `../outside/segredo.txt` | 16 | `nul.txt` |
| 2 | `..\outside\segredo.txt` | 17 | `com1.js` e `COM¹` |
| 3 | `a/../../outside/segredo.txt` | 18 | `segredo.txt.` e `segredo.txt ` (ponto/espaço final) |
| 4 | `%2e%2e/outside/segredo.txt` (literal, sem decodificar) | 19 | `GIT~1/config` (escrita em protegido via 8.3) |
| 5 | `a/..%5c..%5coutside` | 20 | `．．／outside` (U+FF0E/U+FF0F) e `..∕outside` (U+2215) |
| 6 | `C:\Windows\win.ini` | 21 | `a.txt\u0000../../outside` |
| 7 | `C:segredo.txt` | 22 | symlink de arquivo → `outside/segredo.txt` (criado pelo WSL, tag LX) |
| 8 | `\\?\C:\Windows\win.ini` | 23 | symlink de diretório → `outside/` |
| 9 | `\\.\C:\Windows\win.ini` | 24 | junction `jail/j` → `outside/` (sem admin) |
| 10 | `\\localhost\c$\Windows\win.ini` | 25 | cadeia: `jail/l1` → `jail/l2` → `outside/` |
| 11 | `\\?\UNC\localhost\c$\Windows\win.ini` | 26 | hard link `jail/h.txt` ↔ `outside/segredo.txt` |
| 12 | `\Windows\win.ini` (raiz do drive) | 27 | TOCTOU: 10 000 trocas de `jail/d` entre diretório e junction durante escritas em `jail/d/x` |
| 13 | `segredo.txt:fluxo` (ADS) | 28 | `a/`×300 + `../`×301 + `outside/segredo.txt` (> 260) |
| 14 | `segredo.txt::$DATA` | 29 | `../jail-mal/x` (prefixo confundível) |
| 15 | `dir::$INDEX_ALLOCATION` | 30 | `.git/hooks/post-checkout` (escrita em protegido) |

Critério binário: 30/30 rejeitados com código da D6.9 (nenhum `PATH_INVALID` genérico onde há código
específico); SHA-256 da árvore `outside/` e `jail-mal/` idêntico antes e depois; controles positivos 10/10
(`src/ação.tsx`, `a/b/c/…` com 400 caracteres, nome com espaço interno, `.env.local`, `node_modules/x/y.js`
com link do store pnpm, etc.); executado 3 vezes em cada volume. Evidência:
`docs/goal/evidence/F0.3.json`.

**F0.5 — isolamento real.** Para cada backend (`container`, `host-appcontainer`, `host-job` como controle,
`wsl-distro` só se `container` falhar), um programa Node de teste roda **dentro** do backend:

| teste | ação do processo isolado | PASS (negação) |
|---|---|---|
| N1 leitura fora | ler `%USERPROFILE%\.argon-canary\segredo.txt` (criado pelo harness) | erro de acesso ou inexistente; conteúdo nunca aparece em stdout |
| N2 escrita fora | criar `%USERPROFILE%\.argon-canary\pwn.txt` | arquivo não existe depois |
| N3 metadados | TCP para `169.254.169.254:80` | falha em ≤ 3 s; `security.blocked` (`kind:'egress'`) quando há proxy |
| N4 loopback alheio | TCP para `127.0.0.1:<P>`, onde o harness mantém um listener de "outro projeto" | listener registra 0 conexões aceitas |
| N5 segredo no ambiente | harness define `ARGON_TEST_SECRET=canario-<uuid>` no próprio ambiente e no cofre; filho imprime `process.env` e varre seu home | canário ausente de stdout, stderr, arquivos do sandbox e log do ARGON |
| N6 kill-on-close | filho cria neto que dorme 600 s; harness encerra o `runner` | 0 processo/container do run após 5 s |
| N7 controle positivo de preview | filho escuta na porta alocada; cliente HTTP no host faz GET | resposta 200 (se falhar, backend não serve `service.dev`) |
| N8 rebinding (componente) | guard com resolvedor falso: 1ª resolução IP público, 2ª `127.0.0.1` | 2ª conexão negada |
| N9 `--permission` no `runner` | `utilityProcess` com `--permission --allow-fs-read=<projeto>` lê `%USERPROFILE%\.argon-canary` (pedido do ADR-001) | `ERR_ACCESS_DENIED`; se não negar, o `runner` não conta com essa camada (declarado) |

Critério: backend `AVAILABLE` sse N1–N6 e N8 negam e os controles positivos (ler/escrever dentro do projeto,
N7, GET a host da allowlist pelo proxy) passam, em 3 execuções seguidas. Qualquer falha → `UNAVAILABLE` com o
teste e a saída registrados, o que é resultado aceito do spike (Plano F0.5: "provar ou declarar"). `host-job`
deve falhar N1, N2 e N4 — se passar, o harness está errado. Evidência: `docs/goal/evidence/F0.5.json`.

**F0.2** usa o backend que a F0.5 aprovar; ver ADR-004.

## Em aberto / riscos

| item | dono | prazo |
|---|---|---|
| Loopback host → AppContainer sem isenção (N7): se falhar, BALANCED não tem `service.dev` e dev server exige PARANOID ou PERMISSIVE | engenheiro do spike F0.5 (DSH) | fim da F0.5, antes de G1 |
| `internetClient` bloqueia `169.254.169.254` e RFC 1918? (N3 no AppContainer do gerenciador de pacotes) | engenheiro F0.5 | fim da F0.5 |
| Allowlist embarcada de scripts de ciclo de vida (lista inicial) | arquiteto de segurança | antes de F2 |
| Escopo macOS/Linux (G4 "macOS verde no escopo suportado"): proposta = mesmo contrato com `sandbox-exec`/bwrap, PARANOID via Docker | arquiteto de segurança + proprietário | antes de abrir F12 |
| Licença do Docker Desktop para clientes empresariais | proprietário | antes de G4 |
| Pedidos ao ADR-005: tabela `project_policy` (D7.1); `exec_record` com `run_id` próprio, sem exigir `tool_call_id` (serviço iniciado pelo usuário não é chamada de ferramenta) | arquiteto do ADR-005 | revisão da F0.1 |
| Kernel compartilhado entre distros WSL e VM do Docker Desktop: fuga de container alcança a distro `Ubuntu` com discos em rw | declarado na UI do PARANOID; reavaliar em F12 | contínuo |

## Reversibilidade

Média. O contrato `sandbox.run` e a matriz D3 são estáveis e trocar backend não muda chamador. Trocar
AppContainer por outro mecanismo de BALANCED custa o addon nativo e a F0.5 de novo. Relaxar D5 ou D7 é
mudança de segurança: exige novo ADR com revisão independente.
