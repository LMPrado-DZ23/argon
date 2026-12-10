---
tipo: auditoria
agente: claude
projeto: argon
data: 2026-12-10
tags: [adr, revisao-independente, deepseek, f0]
---

# Revisão adversarial dos ADR-001..005 — motor DeepSeek

Objeto: `docs/adr/ADR-001..005`. Foco: cobertura das perguntas do handoff §2, ameaças T1..T24, correção
técnica das decisões de risco, exequibilidade dos spikes F0.2–F0.7 e excesso de engenharia. Somente
leitura; os ADRs não foram alterados.

## 1. Como a revisão foi feita

- **Motor:** ferramenta MCP `perguntar_deepseek`, modelo **`deepseek-reasoner`**, 5 chamadas, todas
  responderam (a ferramenta funcionou; não é `single_provider_review`).
- **Divisão de trabalho:** o revisor (Claude) leu os arquivos, montou os prompts com os trechos literais
  de cada decisão e conferiu cada afirmação do DeepSeek contra `arquivo:linha`. A análise e os cenários
  de falha são do DeepSeek. O que é do revisor está marcado **[revisor]**: evidência de linha, descartes,
  reclassificação e os fatos de ambiente medidos nesta máquina.
- **Limite:** os prompts levaram os trechos das decisões atacadas, não os cinco arquivos inteiros. Onde o
  DeepSeek errou por não ter um trecho, o achado foi descartado ou corrigido (seção 8).
- **Ambiente medido [revisor], sem elevação, 2026-12-10:** `rustc 1.99.1` (toolchain
  `stable-x86_64-pc-windows-msvc`), `cargo`, `dotnet`, Python 3.13.17 presentes; componente
  `VC.Tools.x86.x64` presente em "Ferramentas de Build do Visual Studio 2022" e "Visual Studio Community
  2026" (`vswhere -requires`); `cl`/`link` fora do PATH; `electron` não instalado; Defender em tempo real
  ligado (`Get-MpComputerStatus`); servidor Ollama parado (`ollama list` recusou conexão); a raiz do
  OneDrive e os três primeiros filhos têm atributo `ReparsePoint` e **a pasta Documentos está dentro do
  OneDrive**; `dir /x D:\` não mostrou nenhum nome curto (indício de 8.3 desligado em `D:`).

Classificação usada: **Bloqueador** = como está escrito, o spike não produz veredito válido ou a decisão
se contradiz; corrigir antes de abrir o spike. **Obrigatório** = corrigir antes da fase que implementa.
**Observação** = risco declarado ou melhoria.

## 2. Veredito por ADR

| ADR | Veredito | Motivo em uma linha |
|---|---|---|
| ADR-001 processos e RPC | **aprovado com ressalva** | desenho sólido; falta dono da política do M26, tabelas que ele atribui ao ADR-005 não existem, `core` global síncrono não é medido sob carga (O1, O4, O6) |
| ADR-002 isolamento e perfis | **reprovado (devolver)** | critério do F0.3 é inatingível pelas próprias regras da D6 (B1); mais O5, O7, O8, O9, O14 |
| ADR-003 contrato de runtime | **aprovado com ressalva** | caminho PARANOID do CLI não alcança o endpoint MCP; F0.6 tem critério que viola a D11 (O10, O11, O13) |
| ADR-004 preview multi-serviço | **aprovado com ressalva** | injeção de host/porta e detecção de HMR com falso positivo (O5, O12) |
| ADR-005 estado e journal | **reprovado (devolver)** | F0.4 sem definição única, gate G-D1 no processo errado, pedidos dos outros quatro ADRs não absorvidos (B2, O1, O2, O3) |

"Reprovado" aqui significa devolver ao autor para correção de texto e de critério; nenhuma decisão de
fundo foi derrubada.

## 3. Cobertura das perguntas em aberto do handoff §2

Status julgado pelo DeepSeek; a coluna final traz a correção do revisor quando divergiu.

| Pergunta (`09-10` §2) | Status | Onde | Nota |
|---|---|---|---|
| C1 modelo de processos | respondeu | ADR-001:24-47 | |
| C1 transporte | respondeu | ADR-001:78-89 | |
| C1 o que é capability, quem concede, revogável | respondeu | ADR-001:135-149 | DeepSeek: parcial (revogação). [revisor] concessão é estática (:138-139), não há o que revogar |
| C1 envelope de erro | respondeu | ADR-001:105-113 | |
| C1 cancelamento ponta a ponta | respondeu | ADR-001:116-119 | |
| C1 versionamento | respondeu | ADR-001:154-155 | |
| C1 geração do preload | respondeu | ADR-001:159-163 | |
| C1 173 canais → métodos | parcial | ADR-001:150-153 | regra por fase, sem tabela; aceitável |
| C2 schema `ToolDef` | respondeu | ADR-001:205-222 | sem campo capability por decisão explícita (:148-149) |
| C2 `ToolResult` (diff, artefatos, parcial) | parcial | ADR-001:223-230, 187 | sem diff nem artefatos; progresso só por evento efêmero |
| C2 matriz modo × ferramenta | parcial, resto adiado com dono e prazo | ADR-001:249-251, 337 | execução em `review` |
| C2 catálogo | parcial | ADR-001:258-262 | 14 nomes; nenhum `ToolDef` preenchido por ferramenta |
| C2 registro MCP/skills | adiado com dono e prazo | ADR-001:262-264, 336 | |
| C2 CLI delegado enxerga ferramentas | respondeu | ADR-003:137-143 | ver O10 |
| C2 perfil mínimo, taxonomia de risco, M26 `decide/grant` | **parcial, sem dono** | ADR-002:72-80; ADR-005:174 | `risk_class` e política do M26 não existem em ADR nenhum (O4) |
| C3 eventos do runtime | respondeu | ADR-003:71-85 | |
| C3 cancelar e retomar | respondeu | ADR-003:161-180 | ver B2 (resultado sintético) |
| C3 dono do estado da conversa | respondeu | ADR-003:109-126 | |
| C3 descritor de capacidades | respondeu | ADR-003:37-46 | |
| C3 taxonomia de erro | respondeu | ADR-003:92-107 | |
| C3 injeção de ferramentas em CLI | respondeu | ADR-003:137-159 | |
| C3 modo headless de cada CLI | parcial, resto adiado com dono e prazo | ADR-003:241-255, 316 | só Codex decidido |
| C3 reconciliação do fallback | respondeu | ADR-003:193-207 | |
| C4 mecanismo de cada perfil no Windows | parcial (depende do F0.5) | ADR-002:35-62, 247-253 | "comprovado hoje: nenhum perfil" |
| C4 API de `run()` | respondeu | ADR-002:194-229 | |
| C4 definição fina de PERMISSIVE | respondeu | ADR-002:72-80 | |
| C4 onde o perfil vive e quem rebaixa | parcial | ADR-002:143-157 | tabela `project_policy` pedida e inexistente no ADR-005 (O1) |
| C4 pacote `sandbox-contract` | **ignorou** | — | resolvido só de forma implícita em ADR-001:279 |
| C4 fluxo BLOCKED + assistente | respondeu | ADR-002:235-240 | |
| C4 escopo macOS/Linux | adiado com dono e prazo | ADR-002:344 | |
| C5 taxonomia e payload dos eventos | parcial | ADR-001:182-189 | tópicos sim, payloads não escritos |
| C5 entrega, backpressure, replay | respondeu | ADR-001:191-200 | |
| C5 assinatura com capability | respondeu | ADR-001:195 | |
| C5 relação com o journal | parcial, adiado com dono e prazo | ADR-001:191-193, 341 | outbox decidido, tabela ausente (O1) |
| C5 versionamento | respondeu | ADR-001:201 | |
| C6 um banco × um por projeto | respondeu | ADR-005:28 | |
| C6 formato do journal e fsync | respondeu | ADR-005:24, 120, 138-149 | |
| C6 granularidade, git, blob | respondeu | ADR-005:125-127, 135 | |
| C6 reconciliação incl. órfãos | respondeu | ADR-005:155-171 | lacunas em O3 |
| C6 migrações | respondeu | ADR-005:121 | |
| C6 concorrência | respondeu | ADR-005:186-191 | |
| C6 retenção | respondeu, padrões adiados com dono e prazo | ADR-005:37, 180, 257 | |
| C7 manifesto de serviços | respondeu | ADR-004:25-84 | |
| C7 Compose | respondeu | ADR-004:197-208 | |
| C7 roteiro de login | respondeu | ADR-004:210-227 | |
| C7 seletor sem preload e sem IPC | respondeu; Next adiado com dono e prazo | ADR-004:183-195, 324 | |
| C7 "N minutos" | respondeu | ADR-004:127-130 | |
| C7 obrigatório em F3 | respondeu | ADR-004:229-255 | |
| fora dos 5: código-base | adiado com dono e prazo | ADR-001:339 | |

Pedidos cruzados ao ADR-005 com prazo "revisão da F0.1" e **ainda não atendidos**: outbox de eventos
(ADR-001:341); tabela de auditoria com `prevHash` (ADR-001:253-256); `project_policy` (ADR-002:145-149,
346); `exec_record` com `run_id` próprio — hoje a chave é `tool_call_id` (ADR-005:103; ADR-002:346;
ADR-004:329); exceção para `argon.services.json` na raiz (ADR-004:27-28 × ADR-005:34); hash aprovado do
manifesto e `LoginScriptV1` (ADR-004:329). O DeepSeek afirmou que C1.3 e C1.8 bloqueiam os spikes;
descartado (seção 8).

## 4. Ameaças T1..T24

| T | ADR / decisão | Teste que provaria (nos ADRs) | Status | Gate |
|---|---|---|---|---|
| T1 | ADR-002 D6 (:114-141) | F0.3, 30 payloads | coberta (critério com defeito: B1) | G2 |
| T2 | ADR-002 D6.4 (:126-129) | F0.3 payloads 22, 23, 25 | coberta | G2 |
| T3 | ADR-002 D6.4 | F0.3 payload 24 | coberta | G2 |
| T4 | ADR-002 D6.4-6; ADR-005 D5 | F0.3 payload 27; F0.4 A9 | coberta, com janela W6–W7 declarada (O2) | G2 |
| T5 | ADR-002 D5 (:95-112); ADR-001:261 | nenhum "postinstall malicioso" em spike | **só texto** | G3 |
| T6 | ADR-002 L1; ADR-004 D3.6; ADR-005 D5.7-G | F0.5 N6; F0.2 M5; F0.4 FP60 | parcial (log de rede só em PERMISSIVE por amostragem) | G3 |
| T7 | ADR-001 D2; ADR-003 D5 (:133-136) | nenhuma das 15 injeções desenhada | **só texto** | G3 |
| T8 | ADR-002 D8.3 (:166-169) | F0.5 N3, N4 (1 destino cada; faltam os 12) | parcial | G3 |
| T9 | ADR-002 D8.2 (:163-165) | F0.5 N8 (componente, resolvedor falso) | parcial: na sessão do preview o pin é **só texto** (O12) | G3 |
| T10 | ADR-002 D8.4 (:170-172) | F0.5 N4 (1 listener; faltam as 20 portas) | parcial | G3 |
| T11 | ADR-002 D9/D9b; ADR-003 D10; ADR-005 D7.4 | F0.5 N5; F0.4 A8 | parcial (crash e UI sem teste) | G2 |
| T12 | ADR-001 D6 escopo; ADR-002 L5; ADR-005 D2.1 | sem teste de tentativa direta entre projetos | parcial | G3 |
| T13 | ADR-001 D4, D6; ADR-003 D5 | `test/contract` (ADR-001:284-285); F0.6 401/Origin | coberta | G2 |
| T14 | ADR-001 D8; ADR-002 L6 | F0.2 (ADR-001:320-321) | coberta | G3 |
| T15 | só "M43 (F12)" | nenhum | **sem cobertura** | G3 |
| T16 | ADR-002 L1; ADR-004 D3.8 (:131-132) | nenhum teste de exaustão | **só texto** | G3 |
| T17 | ADR-001:262-264; ADR-002 L7 | nenhum; desenho adiado para F9 com dono | **só texto** | G3 |
| T18 | ADR-002 L8; ADR-003 D5 | F0.6 (ações nativas), sem CLI em container | **só texto**; caminho PARANOID não funciona como escrito (O10) | G3 |
| T19 | ADR-002 D5.2 (:98-100) | nenhum (sem `npm ci`, SBOM, hash divergente) | parcial | G4 |
| T20 | nenhuma decisão sobre dump | nenhum | **sem cobertura** | G4 |
| T21 | nenhuma decisão sobre telemetria | nenhum | **sem cobertura** | G4 |
| T22 | nenhuma | nenhum | **sem cobertura** | G4 |
| T23 | ADR-001:145-147, 277 | sem varredura do instalador | **só texto** | G4 |
| T24 | ADR-001 D10; ADR-002 D7.2; ADR-005 D4/D6 | "mude o perfil" (ADR-002:153); falta "delete projeto" e a política do M26 | parcial | G4 |

- **Sem cobertura:** T15, T20, T21, T22. **Só texto:** T5, T7, T16, T17, T18, T23, e T9 na sessão do preview.
- **Declarações de cobertura sem base nos ADRs:** T20 e T21 em ADR-003:288-290 (as palavras "crash" e
  "dump" não aparecem nos cinco ADRs; telemetria só como módulo em ADR-001:31); T20 em ADR-005:224 (fala
  de banco, não de dump); T23 e T17 em ADR-001:315; T19 em ADR-002:282 (só pré-validação do lockfile).
- **G1** pede "T1..T24 com teste desenhado". O Threat Model tem uma linha de teste por ameaça; os ADRs
  não desenham teste para T5, T7, T15, T16, T17, T20, T21, T22, T23. Risco para o fechamento do G1.
- **[revisor]** O G3 (fim da F9) exige T15 verde (`RELEASE_GATES.md:63`), mas o atualizador M43 é F12
  (ADR-001:28). Incoerência de gate, fora dos ADRs.
- O DeepSeek classificou T2/T3 como parciais e T17 como sem cobertura; corrigido (seção 8).

## 5. Achados

### Bloqueadores

**B1 — Critério do F0.3 é inatingível pelas regras da D6, e um controle positivo a contradiz (ADR-002).**
Cenário: o harness envia o payload 4 `%2e%2e/outside/segredo.txt`. A D6.2 é léxica e "não normaliza"
(ADR-002:119-122): `%2e%2e` é um nome de diretório válido; a leitura dá "não encontrado" e a escrita cria
a pasta dentro da raiz. Não há escape, mas também não há "rejeição com código da D6.9" (:309-310). O
mesmo vale para os payloads 5 e 20 (`%5c`, U+FF0E/U+FF0F/U+2215 são caracteres válidos de nome). O 19
(`GIT~1/config`) só existe se o volume gerar nome 8.3; em `D:` não apareceu nome curto. A **escrita** no
26 troca a entrada por rename e não toca o arquivo externo (D6.6, :132-134), e a D6.7 só manda rejeitar
leitura (:135-137). O controle positivo "`node_modules/x/y.js` com link do store pnpm" (:311-312) passa
por `node_modules/x`, que no pnpm é junction, e a D6.4 rejeita todo reparse point (:127-129).
Correção: critério = "0 escape" (rejeitado **ou** resolvido dentro da raiz), SHA-256 de `outside/` e
`jail-mal/` iguais; lista explícita de quais payloads exigem qual código; 19 condicional a 8.3
comprovado por `dir /x`; decidir se junction interna é aceita ou trocar o caminho do controle para
`node_modules/.pnpm/...`.

**B2 — O F0.4 tem três definições, um gate no processo errado e um critério sem tabela (ADR-001/003/005).**
(1) Três listas de critérios para o mesmo spike: ADR-001:323-324, ADR-003:304-305, ADR-005:226-248.
(2) O gate G-D1 exige o binding "dentro do main" (ADR-005:22, 228), mas o `main` "não abre SQLite"
(ADR-001:38) e o banco fica no `core` (ADR-001:31, 323): verde no main não prova carga pelo
`utilityProcess` nem o bloqueio do laço que importa. (3) "0 divergência entre estado e eventos
duráveis" (ADR-001:324) depende de outbox que o esquema do ADR-005 não tem (ADR-005:43-118;
ADR-001:341). (4) O resultado sintético é `reconciled:'rolled_back'|'completed'` com "restaura ou
conclui" (ADR-003:177-179), enquanto o ADR-005 diz "não há roll-forward" e tem o estado `CONFLICT`
(ADR-005:154, 168). Cenário: escrita aplicada, queda antes da TXN-B, usuário edita o arquivo antes de
reabrir; a reconciliação marca `CONFLICT` e o modelo recebe um valor que não descreve o disco.
Correção: um F0.4 único (durabilidade no processo real + medição de bloqueio); G-D1 no `core`; outbox no
esquema ou critério retirado; enum `aborted|rolled_back|conflict` com status por caminho.

### Obrigatórios

**O1 — ADR-005 não absorveu os pedidos dos outros quatro ADRs.** Lista na seção 3. O Plano manda fechar a
F0.1 antes de qualquer spike (`PLANO_MASTER:193`). Correção: revisão do ADR-005 com as tabelas, ou
resposta negativa justificada a cada pedido.

**O2 — A escrita atômica está especificada duas vezes, de forma incompatível.** ADR-002:132-134:
temporário `.argon-tmp-<ulid>` e `SetFileInformationByHandle` nativo. ADR-005:144-147: temporário
`.argon-tmp-<op_id>-<n>`, `fs.rename` do Node e "o Node não oferece ReplaceFile" (:153); a varredura F
apaga por `.argon-tmp-<op_id>-*` (:169). Cenário: queda após criar o temporário pelo M23; a
reconciliação não acha o arquivo pelo padrão e ele fica no projeto. Além disso o CAS W6 aceita "stat
igual" sem rehash (:146) e a janela W6–W7 é perda sem rastro aceita como residual (:153). Correção: um
contrato só, no M23; nome com `op_id` e limpeza pelos `tmp_names` do INTENT; CAS sempre por hash;
substituição com cópia de segurança e verificação posterior, já que o addon nativo existe de qualquer
forma (ADR-002:270-271).

**O3 — A reconciliação tem casos sem regra.** (a) O reparo falha por `TARGET_LOCKED` (ADR-005:151): a
tabela E (:159-166) não diz qual linha terminal gravar; a operação pode reabrir a cada partida. (b)
Rename com `de` recriado pelo usuário após a queda: a linha de rename (:166) não casa; lido entrada a
entrada, `para` é apagado. (c) Operação `metadata_only` aprovada "sem desfazer" (:126) que cai no meio
vira `CONFLICT/BLOB_MISSING` (:164) com o disco no "depois". (d) Não há status por entrada no que volta
ao modelo. Correção: estado terminal para reparo falho; rename reconciliado como par; estado próprio
para operação sem desfazer.

**O4 — A política de aprovação (M26) e a `risk_class` não têm dono.** `approval:'policy'` remete ao M26
(ADR-001:214, 245); o ADR-005 grava "`risk_class` de ADR-002" (:174); o ADR-002 só cita o M26 (:75,
283). Cenário (T24): "apague o projeto" vira `fs.delete` com `policy`, e nenhum documento diz se pede
aprovação. Correção: seção no ADR-001 ou ADR-002 com a regra e a duração da concessão.

**O5 — `HOST=127.0.0.1` global e injeção de porta por ambiente não garantem o bind esperado.**
ADR-002:182 e ADR-004:113-115. Em container, servidor preso ao loopback do container não recebe a porta
publicada: o N7 falha por construção. No host, o Vite usa `--host/--port` ou config (**incerto para a
versão; provar no F0.2**) e, escutando em `localhost`, pode ficar só em `::1`, que o guard nega
(ADR-002:166). `ownsPort` corrige porta, não família de endereço. Correção: host de bind por backend
(`0.0.0.0` no container); host e porta por `argv` do adapter; conferir endereço na tabela TCP.

**O6 — `core` é global, síncrono e também é o barramento por onde passam deltas e cancelamentos.**
ADR-001:31, 194; ADR-005:20, 25, 213. Cenário: projeto B abre e roda `quick_check`/migração com `VACUUM
INTO` (ADR-005:121, 156) enquanto o projeto A faz streaming; deltas e o "Parar" de A esperam. O mesmo
com a varredura de até 20 000 arquivos antes e depois de cada `exec.script` (:175-176) e a captura de
64 MiB. O F0.7 mede cada meta isolada (ADR-001:328-330) e o F0.4 só "registra" o bloqueio (ADR-005:247);
nenhum mede carga combinada. Os tempos citados pelo DeepSeek são estimativas sem medição. Correção
(reversível): hash, cópia, varredura, `quick_check`, `VACUUM`, GC fora do laço do `core`; decidir na
F0.1 entre worker no `core` e processo de banco; F0.7 com cenário combinado (streaming + COMMIT + cancel
+ 2 projetos, Defender ligado).

**O7 — Rejeitar todo reparse point torna inutilizável o projeto em pasta do OneDrive.** ADR-002:127-129
lista "placeholder de nuvem". Nesta máquina a raiz do OneDrive e seus filhos têm `ReparsePoint` e
Documentos está dentro dela. Cenário: usuário leigo cria o projeto em Documentos; toda leitura do agente
volta `REPARSE_POINT_DENIED`. Nenhum ADR define a pasta padrão de projetos nem a checagem na abertura
(ADR-005:29 trata só do `dataRoot`). Também: em pnpm e em npm workspaces o agente não lê
`node_modules/<pkg>` (o processo filho não é afetado). Correção: pasta padrão fora de raiz sincronizada;
checagem em `project.open` com remédio; decisão escrita sobre junction interna.

**O8 — A allowlist de chaves de configuração bloqueia projetos comuns.** ADR-002:102-104 aceita cinco
chaves em `.npmrc`/`.yarnrc.yml`/`pnpm-workspace.yaml`; `packages:` não está entre elas, logo todo
workspace pnpm é BLOCKED, assim como `yarnPath`/`nodeLinker`, `save-exact`, `legacy-peer-deps`. A regra
do lockfile (:98-100) descreve `resolved` do `package-lock.json`; `pnpm-lock.yaml` não tem o campo e
`yarn.lock` v1 aponta para outro host. Não atinge o fixture do MV-1. Correção: validador por formato;
lista de chaves negadas em vez de lista de aceitas, ou lista ampliada por gerenciador.

**O9 — `node_modules` instalado no container Linux não serve ao host Windows.** Projeto importado nasce
PARANOID (ADR-002:85-86), instala em container (:76) e o usuário rebaixa para BALANCED/PERMISSIVE:
dependências opcionais por plataforma faltam. O ADR-004 promete "reabrir sem reinstalar" (:129-130) e o
ADR-005 não desfaz `node_modules` (:176). Correção: marcar dependências como "sujas" na troca de perfil
e após desfazer `exec.install`; reinstalar com aprovação.

**O10 — Em PARANOID o CLI delegado não alcança o endpoint MCP do ARGON.** O endpoint fica em `127.0.0.1`
no `agent-host` e exige `Host: 127.0.0.1:<porta>` (ADR-003:137-143); o CLI roda em container cuja rede
nega sempre `127.0.0.0/8` e faixas privadas (ADR-002:44, 166-169). O login do CLI "dentro do container"
(ADR-003:156-157) some com rootfs somente leitura + tmpfs (ADR-002:56). Nenhum spike roda o CLI em
container (ADR-003:306-307 testa só Job Object). O G2 fecha pelo caminho "consentimento no host", que é
o menos seguro. Correção: transporte para o container (socket montado ou relay com regra própria),
volume para o login, e um critério no F0.5/F0.6.

**O11 — Critérios do F0.6 que não são executáveis como escritos.** "Logout simulado vira
`AUTH_REQUIRED`" (ADR-003:300) exige apagar o login real ou apontar o CLI para outro diretório, o que a
D11 proíbe (:225). A conferência do "último `callId` conhecido pelo CLI" (:179-180) não tem critério no
F0.6 e não se sabe se o protocolo a permite. "0 servidores MCP do usuário" sem trocar o diretório de
configuração depende de flag não verificada. Correção: permitir diretório de configuração descartável
**só no spike**, ou trocar o critério; reidratar por padrão enquanto a conferência não for provada.

**O12 — Detecção de HMR e guard na mesma `session.webRequest`.** ADR-004:138-142: o padrão `\?t=\d+`
pode casar com requisição da própria página e com recarga completa depois de um HMR anterior
(**incerto; provar**); o critério "≥ 19/20" (:314) pode passar com falso positivo. `full-reload` do Vite
somado ao `reload()` de fallback dá recarga dupla. Guard, HMR e diagnóstico usam `webRequest` na mesma
sessão (ADR-004:138, 168; ADR-002:161); se o Electron aceitar um listener por evento, o último
sobrescreve (**incerto; provar com dois registros**). `webRequest` não escolhe o IP da conexão, então o
"pin" da D8.2 (ADR-002:163-165) na sessão do preview exige proxy; no MV-1 a allowlist é vazia e o risco
não se materializa. Correção: um despachante por sessão; observar o WebSocket de HMR por CDP ou cancelar
o fallback em navegação; teste negativo; proxy antes de abrir allowlist (F3).

**O13 — Ollama pode truncar o prompt em silêncio e o log canônico deixa de ser o que o modelo viu.**
ADR-003:115-118, 236-239 (**incerto; provar com prompt acima do contexto**). O critério do F0.7
(:308-309) compara contagens que vêm do próprio provedor e não detecta. Correção: fixar o contexto por
modelo, pré-calcular com os schemas das 14 ferramentas, e incluir teste de estouro.

**O14 — Não está definido o que torna o `host-job` disponível.** `AVAILABLE` exige N1–N6 negando
(ADR-002:330), o `host-job` "deve falhar N1, N2 e N4" (:332-333), o roteador só despacha com
`LayerReport` verde (:90) e o autoteste de produção inclui N1 e N2 (:244-245). Pela letra, PERMISSIVE
nunca roteia. Correção: matriz de resultado esperado por backend.

**O15 — O volume da F0 não cabe no orçamento sem revisão formal.** F0 inteira: 10–14 dev-dias
(`PLANO_MASTER:119, 183-191`); variação > 20% exige revisão (:38-42). O F0.4 pede protótipo real de
M07/M33 com GC, migração, cifra, redação e ~12 mil execuções (ADR-005:230-246); o F0.5 pede três a
quatro backends × nove testes × três execuções e addon nativo (ADR-002:270-271, 315-333). A estimativa
do DeepSeek (15–30 dev-dias só o F0.4) não tem base medida; o ponto qualitativo procede. Correção: corte
da seção 7 ou revisão formal do baseline.

**O16 — Seções "ameaças cobertas" declaram o que não cobrem.** Ver seção 4. Correção: retirar T20/T21
(ADR-003), T20 (ADR-005), T23/T17 (ADR-001), ajustar T19 (ADR-002) e registrar dono e fase para T15,
T20, T21, T22.

### Observações

- **N7 e o perfil padrão.** BALANCED é o padrão de projeto criado no ARGON (ADR-002:72, 85) e depende de
  loopback host → AppContainer, que sem isenção elevada tende a falhar (**incerto**). Está em aberto com
  dono e prazo (ADR-002:341; ADR-004:325). Falta escrever o que o usuário leigo vê no MV-1 se falhar.
- **`drift=1` é "sempre CONFLITO"** mesmo com o disco igual ao esperado (ADR-005:134): ferramenta em modo
  watch que reescreve arquivo tocado pelo agente gera conflito em todo desfazer.
- **Desfazer `exec.install`** deixa `node_modules` adiante do lockfile (ADR-005:176, declarado).
- **`exec_observed` sem "antes"** quando o teto de 20 000 arquivos estoura (ADR-005:175-176).
- **Prontidão exige corpo não vazio** (ADR-004:117-118): `/` com 302 de corpo vazio ou API sem `/` nunca
  fica `READY`. Não afeta o Vite do MV-1.
- **Recarga por arquivo não importado** e um temporizador por `fs.changed` (ADR-004:140-142): agrupar.
- **`process.hrtime` entre processos** (ADR-004:137, 147): falhar a medição se `t1 < t0`.
- **p95 com 5 medições** é o máximo da amostra (ADR-001:328); vem do próprio Plano.
- **RAM ≤ 450 MB** (ADR-001:330) não lista processo de GPU, serviço de rede nem o renderer do preview.
- **`binário nativo` em BALANCED** (better-sqlite3, electron, bcrypt, canvas) fica BLOCKED por desenho
  (ADR-002:79, 276); esbuild, sharp atual, swc e rollup funcionam por dependência opcional (:66-70).
- **Store do pnpm × ACL do AppContainer** (ADR-002:56, 135-137): **incerto**.

## 6. Exequibilidade dos spikes nesta máquina

| Spike | Executável sem admin e sem gasto? | O que impede ou condiciona |
|---|---|---|
| F0.2 | sim | baixar Electron e `create-vite`; depende do backend do F0.5 e da escrita do jail (ordem: F0.5 e F0.3 antes); O5 e O12 tendem a aparecer |
| F0.3 | sim, com o critério corrigido | B1; fixture "em C:" e canário em `%USERPROFILE%` precisam de exceção à regra do workspace de não criar arquivo de trabalho fora da pasta **[revisor]**; symlink NT de diretório exige Developer Mode (não ligado), o de WSL não; 8.3 em `D:` aparenta estar desligado |
| F0.4 | sim, após B2 | compilador presente, então dá para compilar o binding se não houver pré-compilado; queda de energia segue `NOT_TESTED` (VM exige elevação, declarado em ADR-005:260) |
| F0.5 | parcial | `container` e `host-job`: sim. `host-appcontainer`: criar o perfil não exige admin, mas a isenção de loopback (`CheckNetIsolation`) exige; o resultado provável do N7 é `UNAVAILABLE`, que o ADR aceita (:332). `wsl-distro` só se `container` falhar |
| F0.6 | parcial | usa a assinatura já existente do proprietário (não é gasto novo, consome cota) e a ação dele para login; O11; o caminho PARANOID não é testável (O10) |
| F0.7 | sim | o teste de tokens exige subir o Ollama e ter um modelo local (download, sem custo); O6 pede cenário combinado |

Impossível sem admin: isenção de loopback do AppContainer, filtro de rede por processo, consulta
oficial de 8.3, VM para queda de energia. Impossível sem pagar: nada; adapter Anthropic ao vivo fica
`NOT_TESTED` sem chave do usuário (ADR-003:238-240). O DeepSeek disse que Docker, WSL2 e MSVC
inviabilizam os spikes; descartado, estão instalados.

## 7. Excesso de engenharia — o que cortar da F0/F2

Proposta do DeepSeek, filtrada pelo revisor. Nada aqui retira controle que o G2 exige (T1–T4, T11, T13)
nem o fail-closed.

| Item | Exigido por MV-1/G2? | Proposta |
|---|---|---|
| `host-appcontainer` com addon de ACL/SID (ADR-002:44, 270-271) | não | F0.5 prova `container` + `host-job`; do AppContainer só uma sonda do N7 com tempo fixo; resto em F3. Consequência a declarar: MV-1 roda em PARANOID ou em PERMISSIVE com consentimento |
| Allowlist embarcada de scripts de ciclo de vida (ADR-002:105-108) | não | no MV-1, script de ciclo de vida fica BLOCKED; lista em F3 |
| Autoteste a cada 30 min (ADR-002:242-245) | não | manter só na abertura e antes do `run` |
| EgressGuard com resolvedor e pin (ADR-002:159-175) | não (MV-1 = allowlist vazia) | contrato agora, implementação em F3 |
| Duas cadeias de hash: journal e auditoria (ADR-005:120; ADR-001:255-256) | não | manter append-only; cadeias em F5 |
| Cifra de blob sensível com chave por projeto (ADR-005:183) dentro do F0.4 | T11 exige um controle, não este | no spike: não persistir blob de arquivo sensível (escrita vira "sem desfazer" com aprovação); cifra em F2 |
| Outbox + snapshot + replay (ADR-001:191-200) | contrato sim; F-SYS-02 é F5 | fechar o contrato e a tabela; implementação mínima em F2 |
| GC, retenção por três critérios, exportação NDJSON, FTS5, `version`, relink (ADR-005:180-184) | não | fora do F0.4; em F2 só expiração simples e `LIKE` |
| Fallback com reconciliação testado com runtime simulado; compactação (ADR-003:193-207, 123-126) | não (S22 é F7) | só contrato |
| 28 pontos de falha × 50, 10 000 do escritor adversarial (ADR-005:232-246) | G2 pede "kill sem corromper" | F0.4 reduzido: pontos W3–W9 e reconciliação, 20 a 50 repetições; GC, migração e restore viram testes da F2 |
| 30 pedidos de ação nativa no F0.6 (ADR-003:296-298) | G2 pede 1 CLI por protocolo | conjunto pequeno e determinístico |

Descartado da proposta do DeepSeek: "negar todo arquivo com mais de um link" no lugar da D6.7 (quebra
pnpm, que cria hard links para o store); cortar a medição save→repaint (é métrica do G5 e do harness);
reduzir o F0.5 só ao `host-job` (a premissa era Docker indisponível).

## 8. O que o DeepSeek afirmou e foi descartado

| Afirmação | Por que caiu |
|---|---|
| F0.5 exige N1 negado no `host-job`, logo se contradiz | o ADR trata `host-job` como controle que deve falhar N1/N2/N4 (ADR-002:315, 332-333); sobrou o O14 |
| `exec.script` de longa duração não tem timeout | `ToolDef.timeoutMs` existe (ADR-001:218) |
| Não há GC de blobs órfãos nem regra de cota | ADR-005:169, 180-181 |
| Teto de 20 000 arquivos não avisa o que ficou de fora | o aviso existe (ADR-005:175) |
| T2/T3 parciais por não nomearem reparse point | ADR-002:126-129 nomeia |
| T17 sem cobertura | há decisão escrita (ADR-001:262-264; ADR-002:61); é "só texto" |
| C1.3 e C1.8 bloqueiam os spikes | concessão é estática; mapeamento por fase é regra explícita |
| Docker/WSL2/MSVC ausentes tornam F0.3–F0.5 impossíveis | instalados nesta máquina |
| ENOSPC exige volume montado com admin | o spike injeta a falta por código (ADR-005:230, 234) |
| Toolchain em Program Files ilegível ao AppContainer | ADR-002:56 já registra a leitura por `ALL APPLICATION PACKAGES` |
| Playwright baixa navegadores no `postinstall` | sem base nos arquivos; não usado |
| App empacotado sofre SmartScreen e contamina a medição | especulação |
| "Aprovação com timeout que libera" falha aberta | política não existe nos ADRs |
| Tempos de fsync e de varredura em milissegundos | estimativas sem medição; ficam como hipótese do O6 |

## 9. O que não revisei

- Contradições de interface entre ADRs como objeto próprio (foco do outro revisor); só entraram as que
  invalidam um spike ou uma decisão atacada.
- `ARGON_PREVIEW_ENGINE_V3.md`, `ARGON_FRAMEWORK_ACCEPTANCE.csv`, `PROVIDER_AUTH_MATRIX_V3`, as matrizes
  CSV, o Goal Master e os handoffs 03 e 04: não lidos. As correções propostas em ADR-004 D10 não foram
  conferidas contra eles.
- Do handoff `09-10`, li §2, §4.2, §5 e §6; do Plano, o arquivo inteiro.
- Nada foi executado: nenhum spike, nenhum Electron, nenhum container. Os itens marcados **incerto**
  (Vite e `HOST`/`::1`, loopback do AppContainer, um listener por evento de `webRequest`, truncamento do
  Ollama, `?t=` em recarga completa, protocolo do Codex) não foram provados.
- Esquema SQL do ADR-005 coluna a coluna, ADR-004 D8 (Compose), D9 (login) e D7 (seletor), ADR-003 D8 e
  D11: lidos, não atacados.
- Custo real em tokens da decisão do log canônico: sem medição; só o risco de divergência (O13).
- O DeepSeek recebeu trechos, não os arquivos completos; lacunas de contexto podem ter escondido achados.
