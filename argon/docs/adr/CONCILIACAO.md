# Conciliação dos ADR-001..005 (F0.1) — rastreio dos achados

Data 2026-12-10 · Autor: arquiteto-chefe (Claude Opus) · Entradas: `REVISAO-CODEX-ADRS.md` (10
bloqueadores, 7 obrigatórios, mais 2 obrigatórios e 4 observações do corpo e 5 impactos da §5),
`REVISAO-DEEPSEEK-ADRS.md` (B1, B2, O1..O16, observações, §6, §7), base real `e50c9b3`
(`docs/handoff/05`, `06`). Resultado: ADR-000 (novo) e ADR-001..005 v2, todos
`PROPOSTO v2 — conciliado, aguarda re-revisão independente`.

Resolução: **corrigido** (onde) · **rejeitado** (motivo técnico) · **adiado** (dono e fase).

## 1. Codex

| ID | Achado (resumo) | Resolução | Onde |
|---|---|---|---|
| C-B1 | outbox de eventos duráveis sem tabela no ADR-005 | corrigido: `event_outbox` com `seq` por stream na mesma transação; ADAPTA o `run_journal` da base | ADR-000 §4.1–4.2; ADR-005 D3 (migração 10); ADR-001 D9 |
| C-B2 | processo dono do banco inconsistente (gate no `main`) | corrigido: `core` é o único dono; gate G-D1 no `utilityProcess` `core` empacotado | ADR-000 §1, §7.4; ADR-005 D1.2 |
| C-B3 | códigos de erro divergentes, enum "extensível" | corrigido: registro único com camada, emissor e retry; subconjuntos fechados por canal; `BLOCKED_BACKEND_UNAVAILABLE` fundido | ADR-000 §2 |
| C-B4 | `exec_record` exige `tool_call_id` | corrigido: `run_id` próprio, `tool_call_id` opcional, `started_by` | ADR-000 §5.1 |
| C-B5 | home real do CLI sem especificação | corrigido: exceção única e mínima para `agent.delegated` no host com consentimento (4 variáveis com valores reais, nada do cofre). **Parte rejeitada:** "teste de que o CLI não acessa outros arquivos pessoais" no host — impossível por definição (L8: com consentimento no host o CLI tem as permissões do usuário); contenção só em container (F7) | ADR-002 D9; ADR-003 D5 |
| C-B6 | endpoint MCP em loopback alcançável por outro processo local | corrigido: token por execução + **checagem do PID dono da conexão no Job Object da execução** + sem `Origin` + `Host`/método/tipo + uma execução por endpoint; risco residual de injeção pelo mesmo usuário declarado (não dá privilégio novo) | ADR-003 D5; ADR-000 §7.6 C7 |
| C-B7 | janela CAS W6–W7 aceita perda silenciosa | corrigido: alvo aberto por handle sem compartilhamento de escrita/exclusão, CAS por rehash no handle, alvo → reserva pelo próprio handle, temporário → nome **sem** replace; zero sobrescrita silenciosa como critério | ADR-000 §3; §7.3 C7; §7.4 A9 |
| C-B8 | contagens de F0.3/F0.4 em três lugares | corrigido: uma definição por spike | ADR-000 §7 |
| C-B9 | G1 não fecha só com ADRs | adiado: G1 fecha com re-revisão + spikes executados + F0.8 (dono: orquestrador, fim da F0) | ADR-000 §9 (pendências) |
| C-B10 | G2 exige mais que preview/runtime | adiado: matriz G2 requisito → módulo → teste → evidência (dono: gestor, antes de abrir F2) | ADR-000 §9 (pendências) |
| C-O1 | BALANCED diverge do Threat Model sem decisão | adiado ao proprietário, com padrão conservador (servidor sem rede de saída) | ADR-000 §9 (i); ADR-002 D3 |
| C-O2 | provar `--permission` no Electron 45 empacotado | corrigido: F0.5 N9 no Electron empacotado; tratado como camada adicional, não fronteira | ADR-001 D2; ADR-000 §7.5 |
| C-O3 | 1.400 kills sem justificativa | corrigido: 14 pontos × 20 (estado determinístico × variação de corpus) + 200 aleatórios, justificativa e tempo | ADR-000 §7.4 |
| C-O4 | p95 com 5 amostras | corrigido: regra estatística por N | ADR-000 §0; §7.2, §7.7 |
| C-O5 | quantificar esforço movido para F2 | corrigido: bruto 12–17 dev-dias (30–57 % da F2), líquido 0–9; acima de 20 % → autorização | ADR-000 §9 (iii) |
| C-O6 | atualizar fontes canônicas de fase | adiado: gestor, depois da decisão (iii) | ADR-000 §9; ADR-004 D10 |
| C-O7 | decisões sem dono | corrigido: tabela de pendências com dono e gate; decisões do proprietário com padrão | ADR-000 §9 |
| C-S1a | granularidade de `seq` (journal × turnos × stream) | corrigido: `seq` só do outbox por stream; efêmeros com `eseq`/`afterSeq`; snapshot devolve `snapshotSeq` | ADR-000 §4.2–4.4 |
| C-S1b | superfície dos erros de isolamento | corrigido: tabela causa → código → evento → ação | ADR-000 §2 |
| C-Ob1 | `MessagePort` não autentica contra XSS na própria janela | corrigido: concessões mínimas por papel; teste de concessão e negação por método e principal; recarga/porta | ADR-001 D4.3, D6 |
| C-Ob2 | Docker Desktop como PARANOID tem limites | corrigido: `LayerReport` e UI declaram daemon, kernel compartilhado e volumes | ADR-002 D1, Em aberto |
| C-Ob3 | DPAPI: ACL, backup, recuperação, malware do mesmo usuário | adiado: limite declarado agora; ciclo de vida da chave no construtor do M17 (F2) | ADR-002 D9b |
| C-Ob4 | F0.5 não define backend exigido; F0.6 × "1 CLI por protocolo" | corrigido: critérios `AVAILABLE` por backend; consequência para o MV-1 explícita; G2 pelo Codex com consentimento | ADR-000 §7.5; ADR-002 D3; ADR-003 D12 |
| C-§5.1 | ADR-001 escrito para monorepo novo | corrigido: tabela de migração da base por processo, estrutura dentro do fork | ADR-001 D1, D3, D11 |
| C-§5.2 | jail × limites do servidor/worker existentes | corrigido: a base só tem camada léxica; jail por handle é novo; léxica ADAPTA `normalizeProjectPath` | ADR-002 Contexto, D6.2 |
| C-§5.3 | identidade e sessões do app existente × CLI | rejeitado: o desktop é de usuário único; `lib/identity/*` fica fora (referência para o admin web); a fila roda no modo `individual`, que a base já suporta | ADR-001 D1 |
| C-§5.4 | servidor Next do produto × servidores de projeto | rejeitado: no desktop não há servidor do ARGON (rotas HTTP removidas); só existem servidores de projeto | ADR-004 Contexto |
| C-§5.5 | Postgres como fonte da verdade × SQLite local | rejeitado: premissa factual incorreta — a persistência real é `node:sqlite`; Postgres não tem importador de produção (`docs/handoff/05` §1.3) | ADR-005 Contexto, D1 |

## 2. DeepSeek

| ID | Achado (resumo) | Resolução | Onde |
|---|---|---|---|
| D-B1 | critério do F0.3 inatingível; controle pnpm contradiz a D6 | corrigido: tabela de resultado esperado por payload ("0 escape" + código esperado), regra léxica que recusa `%`, forma 8.3 e confundíveis NFKC; leitura por junção interna só sob `node_modules`; payload 31 e controle pnpm | ADR-000 §7.3; ADR-002 D6.2, D6.4 |
| D-B2 | F0.4 com três definições, gate no processo errado, outbox ausente, sintético `completed` | corrigido: definição única; G-D1 no `core`; outbox no esquema; `reconciled` sem `completed` | ADR-000 §4.5, §7.4; ADR-005 D1.2, D5.1 |
| D-O1 | ADR-005 não absorveu pedidos | corrigido: outbox (§4), `exec_record` (§5.1), `project_policy` (§5.2), auditoria em `tool_call` (cadeia de hash → F5), `argon.services.json` aceito na raiz, hash do manifesto em `project_policy`, `preview_login_script` | ADR-000 §4, §5; ADR-005 D2.3, D3 |
| D-O2 | escrita atômica especificada duas vezes | corrigido: protocolo único com nomes `.argon-tmp-<op>-<n>`/`.argon-bak-<op>-<n>` listados no INTENT, CAS sempre por hash | ADR-000 §3 |
| D-O3 | reconciliação sem regra (lock, par de rename, metadata-only, status por entrada) | corrigido: `TARGET_LOCKED` terminal, par avaliado junto, `UNRECOVERABLE`, status por caminho | ADR-005 D5.3 E; ADR-000 §4.5 |
| D-O4 | M26 e `risk_class` sem dono | corrigido: `risk_class` derivada do efeito; matriz de aprovação; mecanismo ADAPTA `lib/approvals` | ADR-000 §6 |
| D-O5 | `HOST` global e porta por ambiente; IPv6 | corrigido: host e porta pelo argv do adapter, bind por backend, conferência IPv4/IPv6 por `owns` | ADR-002 D9; ADR-004 D3.2 |
| D-O6 | `core` global síncrono como barramento | corrigido: efêmeros e cancelamento não passam pelo `core`; manutenção em `worker_thread`; cenário combinado S5 | ADR-000 §1, §7.7; ADR-005 D1.5 |
| D-O7 | reparse point inutiliza OneDrive e pnpm | corrigido: ancestrais da raiz resolvidos na abertura; raiz sincronizada → `PROJECT_LOCATION_UNSUPPORTED` com pasta padrão; leitura por link interno em `node_modules` | ADR-002 D6.1, D6.4; ADR-000 §9 (vi) |
| D-O8 | allowlist de configuração quebra workspaces pnpm/yarn; lockfile só npm | corrigido: validador por formato de lockfile e allowlist ampliada por gerenciador. **Parte rejeitada:** trocar por denylist (chave nova perigosa passaria por omissão) | ADR-002 D5.2–3 |
| D-O9 | `node_modules` do container serve mal ao host | corrigido: volume nomeado no container; estado por backend; `DEPS_STALE` | ADR-000 §5.3 |
| D-O10 | em PARANOID o CLI não alcança o endpoint MCP | adiado: CLI em container vai para a F7 (arquiteto da F7); MV-1 só com consentimento no host; T18 declarado sem contenção até F7 | ADR-003 D5; ADR-000 §8, §10 |
| D-O11 | critérios do F0.6 inexequíveis | corrigido: `CODEX_HOME` descartável só no spike, login feito pelo proprietário; logout = apagar `auth.json` do spike; conferência de `callId` desligada (reidrata) | ADR-000 §7.6; ADR-003 D4, D11 |
| D-O12 | HMR por `?t=` com falso positivo; listeners de `webRequest` | corrigido: HMR por quadros do WebSocket via CDP; um despachante por sessão; comportamento de dois ouvintes registrado | ADR-004 D4.2, D4.5; ADR-002 D8 |
| D-O13 | Ollama trunca o prompt em silêncio | corrigido na decisão (`num_ctx` explícito, estimativa com schemas, `CONTEXT_OVERFLOW` antes de enviar); teste adiado para F2 (M14) | ADR-003 D4; ADR-000 §7.7 |
| D-O14 | o que torna `host-job` disponível | corrigido: roteamento por camadas exigidas × `LayerReport`; resultado esperado por backend | ADR-002 D1; ADR-000 §7.5 |
| D-O15 | volume da F0 não cabe | corrigido: 13,0 dev-dias (11,5–14,0) com cortes | ADR-000 §8 |
| D-O16 | seções de ameaças declaram cobertura sem base | corrigido: tabela final; T17/T23 tiradas do ADR-001, T20/T21 do ADR-003, T20 do ADR-005, T19 do ADR-002 ajustada | ADR-000 §10; seções "Requisitos e ameaças" dos ADRs |
| D-Ob1 | o que o leigo vê se N7 falhar | corrigido: preview estático da base como fail-closed + escolha entre PARANOID e PERMISSIVE | ADR-002 D3; ADR-004 D11 |
| D-Ob2 | `drift=1` sempre conflito | corrigido: conflito só se o disco ≠ esperado | ADR-005 D4.8 |
| D-Ob3 | desfazer `exec.install` deixa `node_modules` adiante | corrigido: dependências marcadas `stale` | ADR-005 D6.3; ADR-000 §5.3 |
| D-Ob4 | `exec_observed` sem "antes" quando o teto estoura | corrigido: arquivos fora da captura marcados "não desfazível" | ADR-005 D6.2 |
| D-Ob5 | prontidão exige corpo não vazio | corrigido: exigência removida | ADR-004 D3.3 |
| D-Ob6 | recarga por arquivo e um temporizador por evento | corrigido: debounce agregado por projeto | ADR-004 D4.2 |
| D-Ob7 | `hrtime` entre processos (`t1 < t0`) | corrigido: amostra descartada e contada | ADR-004 D4.4 |
| D-Ob8 | p95 com 5 medições | corrigido (igual a C-O4) | ADR-000 §0 |
| D-Ob9 | meta de RAM sem GPU e renderer do preview | corrigido: S4 mede todos os processos contra os 600 MB do G5 | ADR-000 §7.7 |
| D-Ob10 | binário nativo em BALANCED fica BLOCKED | rejeitado (sem mudança): é intencional (Threat Model §5, "build com dependência nativa → PARANOID") e está declarado | ADR-002 D3 |
| D-Ob11 | store do pnpm × ACL do AppContainer | adiado: F3, com o AppContainer completo | ADR-000 §8 |
| D-Ob12 | T15 exigido no G3, M43 só na F12 | adiado: gestor move T15 para G4 nas fontes canônicas | ADR-000 §9, §10 |
| D-§6 | fixture em `C:` e canário em `%USERPROFILE%` | corrigido: fixtures e canários em `F0_WORK`; redirecionamentos e sentinela; `C:` e perfil real `NOT_TESTED` (N1b só enumera, sem criar nada) | ADR-000 §7.0, §7.3, §7.5 |

## 3. Contagem

| Revisão | Corrigido | Rejeitado | Adiado | Total |
|---|---|---|---|---|
| Codex (28 linhas) | 20 | 3 (C-§5.3, C-§5.4, C-§5.5) | 5 (C-B9, C-B10, C-O1, C-O6, C-Ob3) | 28 |
| DeepSeek (31 linhas) | 27 | 1 (D-Ob10) | 3 (D-O10, D-Ob11, D-Ob12) | 31 |
| **Total** | **47** | **4** | **8** | **59** |

Cada linha conta pela resolução principal. Corrigidos do Codex: C-B1..B8, C-O2..O5, C-O7, C-S1a, C-S1b,
C-Ob1, C-Ob2, C-Ob4, C-§5.1, C-§5.2. Rejeições **parciais** dentro de linhas corrigidas: C-B5 (teste de
não-acesso no host) e D-O8 (denylist). Os 10 bloqueadores do Codex e os 2 do DeepSeek: 10 corrigidos
(C-B1..B8, D-B1, D-B2) e 2 adiados por não serem defeito de ADR (C-B9 e C-B10: fechamento de G1/G2).

## 4. Cortes da F0 (risco e fase)

Tabela completa em ADR-000 §8. Resumo: kills do F0.4 de 1.400+500+10.000 para 280+200+2.000 (ampliação
na F2); GC, migração e restaurar sob kill → F2; cifra de blob sensível → F5 (arquivo sensível sem
desfazer até lá); AppContainer completo → F3 (BALANCED não executa no MV-1); `wsl-distro` → F3 só se
preciso; EgressGuard com pin/proxy → F3 (T9 sem cobertura até lá); autoteste periódico → F3; cadeias de
hash → F5; tokens/truncamento do Ollama → F2; CLI em container → F7. Itens da proposta DeepSeek §7
aceitos: todos os listados, exceto os que o próprio revisor descartou (negar todo hard link; cortar
save→repaint; reduzir o F0.5 ao `host-job`).

Esforço resultante: **13,0 dev-dias** (faixa 11,5–14,0), dentro dos 10–14 da F0.

## 5. Decisões pendentes do proprietário

ADR-000 §9: (i) BALANCED sem rede de saída no servidor; (ii) limites de checkpoint; (iii) antecipar
preview e núcleos de M13/M14 para F2 (bruto 30–57 % da F2, acima de 20 %); (iv) escritas internas de
engine (Docker/WSL/registro) × regra do workspace; (v) login dele no `CODEX_HOME` do spike; (vi) projetos
em pasta sincronizada; (vii) teto de gasto; (viii) licença do Docker Desktop. Cada uma tem opção padrão
conservadora em vigor até a resposta.

## 6. O que continua NOT_TESTED até os spikes

- `node:sqlite` no Node embutido do Electron 45, dentro de `utilityProcess` empacotado (F0.4 G-D1).
- `--permission` em `utilityProcess` do Electron 45 empacotado (F0.5 N9).
- Renomear o alvo pelo próprio handle sem `FILE_SHARE_DELETE` e a violação de compartilhamento para
  escritores concorrentes — premissa do ADR-000 §3 (F0.3 C7; F0.4 A9).
- Jail por handle com os 31 payloads e a regra de leitura por junção interna (F0.3).
- Reconciliação, outbox e resultado sintético sob kill (F0.4).
- Job Object com kill-on-close e órfãos (F0.5 N6, F0.2 C4).
- Container como fronteira (F0.5, depende de §9 iv); AppContainer sem perfil criado (sonda F0.5).
- Prontidão tripla, HMR por quadros do WebSocket, L6, bind do Vite com argv (F0.2).
- Codex `app-server` 0.169.0: interrupt, retomada, recusa de ações nativas, endpoint MCP com checagem
  de PID (F0.6, depende de §9 v).
- Latências e RAM com estatística válida, incluindo o cenário combinado (F0.7).
- Fora dos spikes (declarado, fase dona): queda de energia; volume `C:`, ReFS, exFAT, rede, OneDrive;
  8.3 ligado; symlink NT sem Developer Mode; antivírus ≠ Defender; macOS/Linux; Ollama (F2); CLI em
  container (F7); EgressGuard completo (F3).

## 7. O que esta conciliação não resolveu

- A premissa do §3 (troca por handle com modo de compartilhamento restrito) é técnica conhecida mas não
  executada aqui; se cair no F0.3, o protocolo volta ao arquiteto.
- PARANOID e o CLI delegado só ficam provados se o proprietário liberar (iv) e (v); sem isso o MV-1
  executa apenas com consentimento PERMISSIVE.
- A mudança de fase (iii) passa de 20 % no bruto e precisa de autorização; não foi presumida.
- As fontes canônicas (matrizes, gates, Threat Model L5, Preview Engine) seguem sem as correções; é
  trabalho do gestor depois das decisões.
- Nenhuma afirmação sobre o Electron 45 (versões embutidas) foi verificada: o Electron não está instalado.

## 8. Revisão independente e aceite

- Revisão independente inicial: achado P2 documental sobre quatro rótulos ausentes; nenhum P0/P1.
- Follow-up independente: PASS; os quatro rótulos foram conferidos e os seis ADRs não foram aceitos antes
  da revisão.
- Resultado: os cinco ADRs pedidos e o registro comum estão `ACEITO v2`; os spikes e o G1 permanecem
  `NOT_TESTED`/`PENDING` até F0.2–F0.8.
- Evidência: `docs/goal/evidence/F0-01.json`.
