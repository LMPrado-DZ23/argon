# ADR-003 — Contrato de runtime de agente (4 famílias)

Status: **ACEITO v2** · Data 2026-12-10 ·
v1: arquiteto (Claude Opus) · v2 conciliada: arquiteto-chefe (Claude Opus)

Comum e **não redefinido aqui** (ADR-000): processos (§1), códigos de erro e regra de retry (§2),
resultado sintético após queda (§4.5), `exec_record` (§5.1), política de aprovação (§6), spike F0.6
(§7.6), ameaças (§10). Depende de ADR-001 (`ToolDef`/`ToolResult`, RPC) e ADR-002 (`sandbox.run`, D9).

## Contexto

- Quatro famílias (D-03): CLI delegado por protocolo (P01, P03, P04, P05), SDK (P02), API HTTP, local
  (P11, P22, P23, P28–P30). O runtime recebe ferramentas, nunca as cria; CLI por protocolo, não PTY;
  credencial só pelo cofre. Broker não limita CLI delegado (Threat Model §6, L8).
- Revalidação (`docs/goal/REVALIDACAO.md`): Ollama compatível é sem estado e sem `tool_choice` (C9);
  `claude -p` pode passar a `--bare` (C10, R1); termos do Claude Code (C11, B-04); Responses no lugar de
  Assistants (C12); Gemini CLI saiu do público gratuito (C4); `codex app-server` 0.169.0 instalado nesta
  máquina, JSON-RPC por stdio com esquema gerável.
- **Base real:** `lib/ai/*` já tem catálogo de 12 provedores + Ollama/LM Studio locais
  (`provider-catalog.ts:35-36`), descoberta de modelos, resolvedor único (`provider-manager.ts`),
  transporte com HTTPS, recusa de IP privado, DNS validado na conexão e tetos (`provider-transport.ts`),
  chamadas pelo SDK `ai`. O laço da base (`lib/runs/worker.ts`) faz **uma** chamada de modelo por run,
  marca `model_started` antes (efeito incerto vira `INTERRUPTED`, sem segunda chamada automática),
  valida e propõe um snapshot candidato com `lib/projects/generation.ts` (só `<file>`/`<delete>`, nunca
  comando), e tem laço de reparo limitado (`lib/agent/repair`). Gasto novo = R$ 0 (D-17).

## Decisão

### D1. Interface única — NOVO (os adapters HTTP REUSAM `lib/ai/*`)

```ts
export interface RuntimeDescriptor {
  id: string; providerId: `P${number}`; family: 'cli' | 'sdk' | 'http' | 'local';
  models: { id: string; contextTokens: number; outputTokens: number; prices?: PriceRef }[];
  caps: { toolCalling: 'native' | 'partial' | 'none'; streaming: boolean; images: boolean;
          reasoning: 'visible' | 'hidden' | 'none'; nativeSession: boolean; nativeResume: boolean;
          cancel: 'abort' | 'interrupt' | 'kill'; usage: 'reported' | 'estimated' | 'none';
          nativeToolsDisableable: 'proven' | 'unproven' | 'n/a' };
  auth: ('api_key' | 'cli_own_login' | 'cloud_identity' | 'none')[];
  costClass: 'local' | 'subscription' | 'metered';
}
export interface AgentRuntime {
  describe(): RuntimeDescriptor;
  probe(ctx: ProbeCtx): Promise<ProbeResult>;          // F-SET-01; REUSA lib/ai/capability-probes.ts e modelTestFailure
  startTurn(input: TurnInput, emit: (e: RuntimeEvent) => void, signal: AbortSignal): Promise<TurnOutcome>;
  dispose(): Promise<void>;
}
export interface TurnInput {
  runId: string; taskId: string; turnId: string; model: string; mode: Mode;
  system: SystemBlock[]; history: CanonicalMessage[];
  resume?: { handle: string; lastCanonicalSeq: number };
  tools: ToolSpec[];                                  // já filtradas pelo modo
  limits: { maxOutputTokens: number; maxToolCallsPerTurn: number; budgetUsdRemaining?: number;
            contextTokens: number };                  // contexto efetivo fixado pelo catálogo
  credential?: LeaseHandle;
}
export type ProbeResult = { ok: true; latencyMs: number; model: string; authMode: string;
  costOfProbeUsd: number | null } | { ok: false; error: RuntimeError };
export interface RuntimeError { code: RuntimeErrorCode /* ADR-000 §2, subconjunto RUNTIME_ERRORS */;
  retry: RetryRule /* derivado do registro, não escolhido */; retryAfterMs?: number;
  providerCode?: string; message: string /* redigido */ }
```

`createRuntime` é o único export de cada `packages/runtime-*`; o supervisor (M10, no `agent-host`) é o
único consumidor; nenhum runtime importa broker, cofre ou banco.

### D2. Eventos normalizados — NOVO

```ts
export type RuntimeEvent =
  | { t: 'turn.started'; turnId: string; runtimeId: string; model: string }
  | { t: 'text.delta'; text: string } | { t: 'reasoning.delta'; text: string }
  | { t: 'tool.call'; callId: string; name: string; input: unknown; via: 'native' | 'mcp' | 'file_proposal' }
  | { t: 'tool.result.observed'; callId: string; ok: boolean }
  | { t: 'native.action.blocked'; kind: 'shell' | 'file' | 'web' | 'other'; detail: string }
  | { t: 'usage'; input: number; output: number; cacheRead?: number; cacheWrite?: number;
      reasoning?: number; source: 'reported' | 'estimated' }
  | { t: 'session.handle'; handle: string }
  | { t: 'auth.required'; method: 'cli_own_login' | 'api_key'; hint: string }
  | { t: 'turn.completed'; stop: 'end' | 'tool_use' | 'max_tokens' | 'refusal' | 'cancelled' | 'error' }
  | { t: 'error'; error: RuntimeError };
```

O supervisor converte para os tópicos do ADR-001 D9 (deltas efêmeros pelo caminho 1 do ADR-000 §1).
Raciocínio nunca é reenviado a outro provedor.

### D3. Erros — referência

Códigos, camadas e regra de retry: ADR-000 §2 (subconjunto `RUNTIME_ERRORS`). Regras desta família que
dependem do registro: `AUTH_*`, `QUOTA_EXCEEDED`, `PERMISSION_DENIED`, `NATIVE_TOOLS_ACTIVE` nunca trocam
de provedor sozinhos; só `retry:'elsewhere'` dispara fallback (D9). Tabela de classificação por
`providerCode` testada por caso.

### D4. Dono do estado da conversa: o ARGON — ADAPTA

O log canônico é a tabela `messages` da base (ADAPTA: ganha `role:'tool'`, `parts_json`, `seq` por run e
`origin` — ADR-005 D3), gravada pelo `core` a pedido do supervisor. Ele é a verdade para todas as famílias:

- **HTTP e local:** sem estado no provedor; cada turno reconstrói o histórico (a base já faz:
  `RunQueue.enqueue` congela até 12 mensagens no `frozen_input` — REUSA o congelamento e o digest de
  integridade; o limite de 12 vira parâmetro). Onde o provedor guarda estado por padrão (Responses), o
  adapter usa o modo sem armazenamento (F7).
- **Contexto efetivo (corrige DeepSeek O13):** o catálogo fixa `contextTokens` por modelo e, no Ollama,
  o adapter envia `num_ctx` explícito; o supervisor estima a entrada **incluindo os schemas das
  ferramentas** e, se passar, devolve `CONTEXT_OVERFLOW` antes de enviar — nunca conta com truncamento
  silencioso do servidor. Teste de estouro na F2 (M14).
- **CLI delegado:** a sessão nativa é cache; o ARGON guarda `handle` por `(taskId, runtimeId)` e o
  `lastCanonicalSeq`. Retoma nativo só se o handle é válido, o runtime é o mesmo e não houve queda; em
  qualquer dúvida **reidrata** (sessão nova semeada com resumo + últimos N turnos literais, declarada
  como "contexto reconstruído"). A conferência do último `callId` contra o log fica desligada até ser
  provada (ADR-000 §7.6, NOT_TESTED).
- Compactação: > 70 % da janela → resumo com o mesmo runtime (custo contado), gravado com proveniência;
  literais os resultados dos últimos 3 turnos.

### D5. Como as ferramentas chegam a cada família

- **HTTP, SDK, local — tool calling nativo (NOVO sobre `lib/ai/*`):** `ToolSpec` em JSON Schema do zod;
  o laço é do supervisor; cada `tool.call` vira `tool.invoke` no `core` (pipeline ADR-001 D10). O runtime
  não executa nada. `toolCalling:'partial'`: chamada que não valida volta ao modelo como erro; 3
  inválidas seguidas → `TOOL_PROTOCOL_ERROR`.
- **Proposta de arquivos (REUSA `lib/projects/generation.ts`):** para runtime com `toolCalling:'none'` ou
  `'partial'` no modo `build`, o modelo pode responder no formato estruturado da base (só `<file>` e
  `<delete>`; o parser recusa qualquer outra tag e nunca aceita comando). Cada bloco vira
  `tool.call{via:'file_proposal'}` de `fs.write`/`fs.delete` e passa pelo **mesmo** pipeline (jail,
  checkpoint, aprovação). Regra que fica: **nenhum texto do modelo vira execução** (B2); proposta de
  arquivo é dado validado com efeito de escrita local, igual a uma chamada de ferramenta.
- **CLI delegado (NOVO):**
  - Processo: o `agent-host` pede `runtime.cli_spawn`; o `core` aplica `sandbox.check` e o
    consentimento e chama `sandbox.run({op:'agent.delegated', startedBy:'agent'})` no `runner` (ADR-002
    D10); stdio retransmitido ao `agent-host` por `MessagePort`; `exec_record.kind='cli'`.
  - **Onde roda no MV-1:** só no host (`host-job`), com consentimento por projeto registrado e a frase
    "este agente roda com as permissões do seu usuário". Ambiente: exceção do ADR-002 D9 (perfil real do
    usuário, para o login que ele mesmo fez). **Em container: adiado para a F7** (DeepSeek O10): o
    endpoint MCP em `127.0.0.1` do host não é alcançável de rede interna de container, e o login do CLI
    precisa de volume próprio (`argon-cli-home-<projectId>`); o transporte fica para o arquiteto da F7.
    Até lá, T18 é contido só por consentimento (ADR-000 §10).
  - **Endpoint MCP do ARGON por execução**, no `agent-host`, streamable HTTP em `127.0.0.1`, porta
    efêmera, aberto no início e fechado no fim da execução, que expõe só `tools/list` e `tools/call` das
    ferramentas do modo da tarefa. Defesas (corrige Codex B6): (1) token de 256 bits por execução,
    passado ao CLI por variável de ambiente, nunca em argv; (2) **dono da conexão:** a cada conexão
    aceita, o `agent-host` pede ao `runner` (que tem o Job Object) o PID dono da porta remota
    (`tcpOwner`) e recusa se o PID não está no Job Object daquela execução — outro processo local, mesmo
    com o token, é recusado; (3) recusa requisição com cabeçalho `Origin` (navegador, inclusive a página
    do preview, cuja sessão também nega loopback fora das portas do projeto, ADR-002 D8); (4) exige
    `Host: 127.0.0.1:<porta>`, método `POST`, `Content-Type: application/json`, corpo ≤ 1 MiB; (5) uma
    execução por endpoint. **Risco residual declarado:** um processo do mesmo usuário pode injetar código
    num processo do CLI dentro do job ou ler a memória dele; isso não dá a ele nada além do que já tem
    (as permissões do usuário, que o CLI no host também tem). Outro usuário do Windows não lê o ambiente
    nem a memória do processo e não passa da checagem de PID.
  - Ações nativas desligadas: o adapter configura o CLI para não carregar MCP, hooks, plugins ou
    instruções do usuário além do endpoint do ARGON e para negar shell, patch, leitura/escrita fora do
    MCP e web; pedido de aprovação nativa é recusado e vira `native.action.blocked`. Isso **reduz a
    superfície e não é fronteira**. Sem prova para a versão instalada (`nativeToolsDisableable !==
    'proven'`), o consentimento acrescenta "ações nativas do CLI não puderam ser desligadas"; sem
    consentimento → `NATIVE_TOOLS_ACTIVE`.

### D6. Cancelamento — NOVO

| Família | Mecanismo | Garantia |
|---|---|---|
| HTTP/local/SDK | `AbortSignal` aborta o stream | nenhuma `tool.call` não despachada é executada |
| CLI Codex | `turn/interrupt`; sem confirmação em 2 s → `killTree` no `runner` | sessão preservada quando o interrupt é aceito |
| CLI Claude (F7) | interrupção do `stream-json` se existir; senão `killTree` | idem |

Ferramenta em execução: o dispatcher cancela (escrita é atômica, ADR-000 §3; processo por `killTree`).
O cancelamento vai do `main` direto ao `agent-host` e ao `runner` (ADR-000 §1, caminho 3). Metas:
nenhuma nova chamada 500 ms após cancelar; árvore encerrada ≤ 2 s.

### D7. Retomada — ADAPTA `RunQueue.reconcile`

A base já distingue resposta durável de chamada incerta: run com `model_started` sem `output` vira
`INTERRUPTED` com "sem segunda chamada automática"; com `output` gravado volta para `QUEUED`. ARGON
mantém isso e acrescenta: para cada chamada de ferramenta com `INTENT` sem fase terminal, a reconciliação
do ADR-005 D5 desfaz ou marca conflito, e o supervisor grava no log canônico o **resultado sintético do
ADR-000 §4.5** (`reconciled: 'not_applied'|'rolled_back'|'conflict'|'unrecoverable'` + status por
caminho). Não existe `completed`: não há roll-forward (corrige DeepSeek B2.4). Retomar = novo turno a
partir do log, decidido pelo usuário.

### D8. Custo e tokens — ADAPTA

Uso reportado quando existe (a base já grava `usage` com `outputTokens/totalTokens` e marca
`MODEL_USAGE_UNKNOWN` quando falta — REUSA); senão estimativa marcada `estimated`. Preço:
`packages/catalog/prices.json` versionado com data e fonte por modelo. `subscription` mostra tokens e
"coberto pela assinatura"; `local` mostra 0 e tempo. Orçamento por tarefa: REUSA `lib/budgets/run-limits`
(`maxModelCalls`, `maxOutputTokens`, imutáveis por gatilho) e acrescenta custo estimado antes do turno →
`BUDGET_EXCEEDED`.

### D9. Fallback e reconciliação — NOVO (contrato; S22 é F7)

Lista ordenada de runtimes permitidos por tarefa + orçamento. Só `retry:'elsewhere'` dispara. Passos:
(1) encerra o turno (D6); (2) se houve escrita desde o último checkpoint: compara o hash atual de cada
arquivo tocado com o `afterHash` do último `ToolResult`; diferença ou `INTENT` sem terminal →
`CONFLICT`, tarefa bloqueada, decisão do usuário; (3) o runtime alternativo não sobe de classe de custo
sem consentimento (nunca `subscription`/`local` → `metered` sozinho; orçamento 0 ⇒ `metered` nunca);
(4) novo runtime recebe o log canônico e nota de sistema; (5) `runtime.fallback` durável. No MV-1 a
lista tem um runtime; o contrato é testado com runtime simulado.

### D10. Credencial e redação — ADAPTA

O valor da chave existe só: no cofre (`main`); num `lease` em memória do `agent-host` para o cabeçalho
HTTP (REUSA o transporte de `lib/ai/provider-transport.ts`, que recusa IP privado e valida o DNS na conexão); ou
na variável de ambiente do CLI no modo API-key, injetada pelo `runner`. Nunca em argv, prompt, log
canônico, evento, auditoria, preview ou erro. Redação: REUSA `lib/security/secret-content.ts` + valores
arrendados por impressão digital. Ambiente do CLI: ADR-002 D9 (com a exceção de `agent.delegated`).

### D11. Política de autenticação por família — REUSA os princípios D-03

| Família | O ARGON faz | O ARGON nunca faz |
|---|---|---|
| CLI delegado | detecta binário e versão; consulta login **pelo próprio CLI**; mostra o comando oficial de login e pode abri-lo num terminal externo | ler `~/.claude/.credentials.json`, `~/.codex/auth.json`, keyring ou cookies; copiar ou trocar o diretório de configuração do CLI **em produção**; tela de login de terceiros; modificar ou empacotar o binário (até B-04); revender |
| SDK | (F7) chave do usuário via cofre | empacotar executável antes dos Commercial Terms |
| API HTTP | chave na janela `secret`, guardada no cofre, testada com a chamada mais barata, custo mostrado antes | logar, enviar ao modelo, usar chave paga do ARGON |
| Local | URL; loopback por padrão (REUSA a descoberta de `provider-catalog.ts`, declarada e desligável — N12); TLS fora de loopback | `http://` não-loopback; exigir conta |

No spike F0.6, e só nele, o `CODEX_HOME` aponta para um diretório descartável dentro do workspace e o
**proprietário** faz o login ali (ADR-000 §7.6, §9 v). Comuns: sessão expirada → `AUTH_EXPIRED`, tarefa
pausa com checkpoint, nunca fallback para API faturada; CI falha se o código contiver leitura dos
caminhos de credencial de outros apps.

### D12. O que entra no MV-1

- **HTTP:** adapter OpenAI-compatível (núcleo de M14) contra Ollama local (P11), REUSA `lib/ai/*` e o
  SDK `ai`; adapter Anthropic Messages (M11, P06) coberto por testes de contrato com respostas gravadas
  e, ao vivo, só com chave do usuário (sem chave: `NOT_TESTED`). O provedor determinístico da base
  (`tests/fixtures/ai-gateway.mjs`) é o runtime das 20 tarefas de referência e do E2E.
- **CLI:** Codex `app-server` 0.169.0 (núcleo de M13), esquema gerado e versionado; uso local com o
  login do próprio usuário, só com consentimento no host; distribuir continua bloqueado por B-04.
- Claude Code `-p --output-format stream-json`: F7 (risco `--bare` registrado; F0.6 só registra flags).
- Gemini: P04 PARTIAL; caminho Google é a API (P08) na F7. SDK P02: fora do MV-1.
- Antecipar os núcleos de M13 e M14 para a F2 é decisão pendente ADR-000 §9 (iii), quantificada lá.

## Alternativas consideradas

| Alternativa | Por que foi rejeitada |
|---|---|
| Estado da conversa no provedor/CLI | Ollama não tem estado; fallback perderia contexto |
| Duas interfaces (CLI × API) | dois laços, dois modelos de erro |
| Só tool calling, descartando a proposta de arquivos da base | modelos locais fracos falham no tool calling; a proposta estruturada já é testada e não executa nada |
| MCP por stdio com executável próprio | exigiria Node separado (`RunAsNode` desligado) ou binário extra |
| Endpoint MCP protegido só por token | qualquer processo que leia o token (mesmo usuário, depurador) entra; a checagem de PID no job fecha isso para processos fora do job |
| Named pipe com ACL no lugar de TCP | o Codex fala MCP por stdio ou HTTP; pipe exigiria relay executável (mesmo problema do stdio) |
| CLI em container já no MV-1 | endpoint inalcançável sem transporte novo; prova não cabe na F0 |
| Claude Code no MV-1 | risco `--bare`, termos, flags não verificadas |
| Fallback automático entre quaisquer provedores | assinatura → faturada e reconciliação de escrita |

## Consequências

Boas: um laço e uma taxonomia para as 4 famílias; reaproveita o catálogo, o transporte e o laço durável
da base; o MV-1 fecha G2 a custo zero. Ruins: reenviar histórico custa tokens; reidratar é com perda e é
declarado; o endpoint MCP é superfície nova com teste negativo próprio (F0.6 C7); CLI no MV-1 roda com as
permissões do usuário (consentido e declarado).

## Requisitos e ameaças

F-AGT-01, F-AGT-02, F-CHT-02, F-CHT-04, F-PRJ-06, F-SET-01, F-SET-02, F-SET-03, S01, S02, S28, S19, S22.
Ameaças: T7 (D5: nenhum texto vira execução; saída de ferramenta como dado), T11 (D10), T13 (endpoint),
T18 (consentimento no MV-1; contenção F7), T24 (ferramentas do CLI pelo broker). **Corrigido da v1:** T20
e T21 não são cobertos por este ADR (ADR-000 §10).

## Spikes

F0.6 (ADR-000 §7.6). F0.4 A7 prova o resultado sintético; F0.5 N6 prova que o processo do CLI morre com o
`runner`; F0.7 S6 mede a sobrecarga do dispatcher.

## Em aberto

ADR-000 §9 (iii), (v), (vii) e pendências: transporte do endpoint para container (F7); adapters Claude
Code, Antigravity/Gemini, OpenCode, SDK, Responses (F7); tabela de preços (F2); parecer B-04
(proprietário, antes de F12). Riscos: R1 (`--bare`); mudança do protocolo `app-server` entre versões
(versão fixada, esquema testado no CI); modelo local fraco para `build`.

## Reversibilidade

Alta para adapters (trocar Codex por Claude Code é trocar um pacote). Média para o log canônico como
verdade. Baixa para as regras de autenticação (D-03, só o proprietário muda).
