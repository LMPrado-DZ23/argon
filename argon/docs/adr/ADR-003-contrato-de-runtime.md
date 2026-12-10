# ADR-003 — Contrato de runtime de agente (4 famílias)

Status: PROPOSTO (aguarda revisão independente) · Data 2026-12-10 · Autor: arquiteto (Claude Opus)

Depende de ADR-001 (processos, envelope, eventos, `ToolDef`/`ToolResult`). Referencia ADR-002
(perfis e `run()`), ADR-005 (tabelas, journal, reconciliação).

## Contexto

- Quatro famílias (D-03; `PROVIDER_AUTH_MATRIX_V3` §2): **CLI delegado** por protocolo estruturado
  (P01 Claude Code, P03 Codex, P04 Gemini, P05 OpenCode), **SDK** de agente (P02), **API HTTP**
  (P06–P10, P12–P21, P24–P27), **local/compatível** (P11, P22, P23, P28–P30). O runtime recebe
  ferramentas e nunca as cria (runtime ↛ broker); CLI por protocolo, não PTY; credencial só pelo cofre.
- Fronteira real por família (`THREAT_MODEL_V3` §6): API e local só têm as ferramentas do broker; CLI
  delegado tem as permissões do usuário e **o broker não o limita** (L8, T18).
- Revalidação (`docs/goal/REVALIDACAO.md`): Ollama compatível com OpenAI é **sem estado** e sem
  `tool_choice` (C9); `claude -p` terá `--bare` (sem OAuth) como padrão, sem data (C10, risco R1);
  embutir Claude Code exige Commercial Terms e proíbe oferecer login claude.ai, intermediar
  credencial, modificar binário, revender; login do próprio usuário no binário intocado é permitido
  (C11; B-04); OpenAI recomenda Responses e encerrou Assistants (C12); Gemini CLI deixou de atender
  gratuito e AI Pro/Ultra desde 2026-06-18, substituído pelo Antigravity CLI (C4); `codex app-server`
  (JSON-RPC por stdio, esquema gerável) é o protocolo de CLI mais documentado, com partes experimentais.
- Limites do proprietário (D-17): gasto novo = R$ 0; sem API paga como fallback.
- Em aberto segundo `09-10` §2 C3: eventos, cancelar/retomar, dono do estado da conversa, descritor de
  capacidades, taxonomia de erro para o fallback (S22), injeção de ferramentas em CLI, modo headless
  de cada CLI, reconciliação quando o fallback troca de provedor no meio da escrita. Achado A2: G2
  exige 1 CLI por protocolo em F2, mas M13 é F7.

## Decisão

### D1. Interface única

Todo runtime vive no `agent-host` (ADR-001 D1) e implementa:

```ts
// packages/shared/src/runtime/contract.ts — especificação
export interface RuntimeDescriptor {
  id: string;  providerId: `P${number}`;  family: 'cli' | 'sdk' | 'http' | 'local';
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
  probe(ctx: ProbeCtx): Promise<ProbeResult>;          // "testar conexão" (F-SET-01)
  startTurn(input: TurnInput, emit: (e: RuntimeEvent) => void, signal: AbortSignal): Promise<TurnOutcome>;
  dispose(): Promise<void>;
}
export interface TurnInput {
  runId: string; taskId: string; turnId: string; model: string; mode: Mode;
  system: SystemBlock[];
  history: CanonicalMessage[];           // famílias sem estado: sempre; com sessão: só se reidratar
  resume?: { handle: string; lastCanonicalSeq: number };   // famílias com sessão nativa
  tools: ToolSpec[];                     // do broker, já filtradas pelo modo (JSON Schema via z.toJSONSchema)
  limits: { maxOutputTokens: number; maxToolCallsPerTurn: number; budgetUsdRemaining?: number };
  credential?: LeaseHandle;              // ADR-001: vault.lease, nunca o valor no input serializado
}
export type ProbeResult = { ok: true; latencyMs: number; model: string; authMode: string;
  costOfProbeUsd: number | null } | { ok: false; error: RuntimeError };
```

`createRuntime(descriptorConfig)` é o único export de cada pacote `packages/runtime-*`. O supervisor
(M10) é o único consumidor; nenhum runtime importa o broker, o cofre ou o banco.

### D2. Eventos normalizados

```ts
export type RuntimeEvent =
  | { t: 'turn.started'; turnId: string; runtimeId: string; model: string }
  | { t: 'text.delta'; text: string }
  | { t: 'reasoning.delta'; text: string }                     // só se caps.reasoning === 'visible'
  | { t: 'tool.call'; callId: string; name: string; input: unknown; via: 'native' | 'mcp' }
  | { t: 'tool.result.observed'; callId: string; ok: boolean }  // só CLI: o resultado já passou pelo broker
  | { t: 'native.action.blocked'; kind: 'shell' | 'file' | 'web' | 'other'; detail: string }
  | { t: 'usage'; input: number; output: number; cacheRead?: number; cacheWrite?: number;
      reasoning?: number; source: 'reported' | 'estimated' }
  | { t: 'session.handle'; handle: string }
  | { t: 'auth.required'; method: 'cli_own_login' | 'api_key'; hint: string }
  | { t: 'turn.completed'; stop: 'end' | 'tool_use' | 'max_tokens' | 'refusal' | 'cancelled' | 'error' }
  | { t: 'error'; error: RuntimeError };
```

O supervisor converte para os tópicos do ADR-001 D9 (`agent.*`, `tool.*`, `runtime.*`). Texto de
raciocínio nunca é reenviado a outro provedor.

### D3. Erros normalizados

```ts
export const RuntimeErrorCode = z.enum(['AUTH_REQUIRED','AUTH_EXPIRED','AUTH_FAILED',
  'PERMISSION_DENIED','QUOTA_EXCEEDED','RATE_LIMITED','CONTEXT_OVERFLOW','REFUSAL',
  'TOOL_PROTOCOL_ERROR','INVALID_REQUEST','PROVIDER_UNAVAILABLE','RUNTIME_CRASHED',
  'RUNTIME_INCOMPATIBLE','NATIVE_TOOLS_ACTIVE','CANCELLED','BUDGET_EXCEEDED','UNSUPPORTED']);
export interface RuntimeError { code: z.infer<typeof RuntimeErrorCode>;
  retry: 'same' | 'elsewhere' | 'never' | 'after_user_action'; retryAfterMs?: number;
  providerCode?: string; message: string /* redigido */ }
```

Regra de classificação fixa (testada por tabela): `AUTH_*`, `QUOTA_EXCEEDED`, `PERMISSION_DENIED`,
`NATIVE_TOOLS_ACTIVE` → `after_user_action` (nunca trocam de provedor sozinhos);
`RATE_LIMITED` → `same` com `retryAfterMs`, depois `elsewhere`; `PROVIDER_UNAVAILABLE` e
`RUNTIME_CRASHED` → `elsewhere`; `CONTEXT_OVERFLOW` → `same` após compactação; `INVALID_REQUEST`,
`RUNTIME_INCOMPATIBLE` → `never` (bug ou versão; aparece no diagnóstico). Estes códigos estendem o
`ErrorCode` do ADR-001.

### D4. Dono do estado da conversa: o ARGON

O **log canônico** da conversa (mensagens do usuário e do assistente, chamadas e resultados de
ferramenta com `auditId`, uso, troca de runtime, resumos de compactação) é gravado pelo supervisor no
`core` (tabelas do ADR-005). Ele é a verdade para todas as famílias:

- **HTTP e local (inclui Ollama):** sem estado do lado do provedor. Cada turno envia o histórico
  reconstruído do log canônico. Onde o provedor guarda estado por padrão (OpenAI Responses), o adapter
  usa o modo sem armazenamento e reenvia o necessário (inclusive raciocínio cifrado, se a API exigir),
  para que trocar de provedor não perca nada. Verificar na F7 com o adapter M12.
- **CLI delegado:** a sessão nativa é **cache**. O ARGON guarda o `handle` (id de thread/sessão) por
  `(taskId, runtimeId)` e o `lastCanonicalSeq` correspondente. Retoma nativo quando o handle é válido,
  o runtime é o mesmo e não há divergência; senão **reidrata**: nova sessão semeada com resumo do log
  canônico + últimos N turnos literais, declarado ao usuário como "contexto reconstruído".
- Compactação: ao estimar > 70% da janela do modelo, resume turnos antigos com o mesmo runtime (custo
  contado), grava o resumo como mensagem com proveniência e mantém literais os resultados de ferramenta
  dos últimos 3 turnos. Para CLI, a compactação nativa do CLI é aceita, mas o log canônico não é
  apagado.

### D5. Como as ferramentas do broker chegam a cada família

- **HTTP, SDK, local:** tool calling nativo do provedor com os `ToolSpec` (JSON Schema do zod). O loop
  é do supervisor: o modelo propõe `tool.call`; o supervisor chama `tool.invoke` no `core` (pipeline
  do ADR-001 D10); devolve o `ToolResult` no turno seguinte. O runtime não executa nada.
- `caps.toolCalling === 'none'`: o runtime só roda em `chat` e `plan`. `partial` (comum em modelo
  local): chamada que não valida no zod volta ao modelo como erro; 3 inválidas seguidas encerram o
  turno com `TOOL_PROTOCOL_ERROR`. **O ARGON nunca interpreta texto livre ou tags do modelo como
  ação** (B2 do Open Lovable).
- **CLI delegado:** o `agent-host` abre, por execução, um **endpoint MCP** (streamable HTTP) em
  `127.0.0.1`, porta efêmera, com token de 256 bits passado ao CLI por variável de ambiente (nunca em
  argv), que exige `Authorization`, recusa qualquer requisição com cabeçalho `Origin`, exige
  `Host: 127.0.0.1:<porta>`, expõe só `tools/list` e `tools/call` das ferramentas do modo da tarefa, e
  fecha ao fim da execução. Toda chamada passa pelo mesmo pipeline do broker. Diferença para o B1 do
  Open Lovable: autenticado, sem `Origin`, uma execução por vez, efeitos gateados por modo, jail e
  aprovação.
- **Ferramentas nativas do CLI desligadas:** o adapter configura o CLI para não carregar servidores
  MCP, hooks, plugins ou instruções do usuário além do endpoint do ARGON, e para negar toda ação
  nativa (shell, patch, leitura/escrita fora do MCP, web). Pedido de aprovação nativa que chegue ao
  ARGON é **recusado automaticamente** e vira `native.action.blocked`. Isso reduz a superfície, mas
  **não é a fronteira**: o CLI delegado sempre exige perfil PARANOID (container) ou consentimento por
  projeto registrado, com a frase "este agente roda com as permissões do seu usuário" (ADR-002 D2/L8,
  `THREAT_MODEL_V3` §5–§6). Se o desligamento não está provado para a versão instalada
  (`nativeToolsDisableable !== 'proven'`), o consentimento mostra também "ações nativas do CLI não
  puderam ser desligadas"; sem consentimento nem container → `NATIVE_TOOLS_ACTIVE`/`BLOCKED_PROFILE`.
- O processo do CLI é pedido pelo `agent-host` ao `core` (método `runtime.cli_spawn`, capability só
  do `agent-host`); o broker chama `sandbox.run({ op: 'agent.delegated' })` (ADR-002 D10, cujos únicos
  chamadores são broker e preview) e ele nasce no `runner` do projeto. Stdio é retransmitido ao
  `agent-host` por `MessagePort`. O login do CLI é sempre o do próprio CLI: em PARANOID o usuário faz o
  login do CLI dentro do container (o ARGON nunca copia credencial do host para lá); com consentimento
  no host, o `agent.delegated` precisa do diretório pessoal real do usuário (exceção à allowlist de
  ambiente do ADR-002 D9, a fechar com o ADR-002).

### D6. Cancelamento

| Família | Mecanismo | Garantia |
|---|---|---|
| HTTP/local/SDK | `AbortSignal` aborta o stream | nenhuma `tool.call` emitida e ainda não despachada é executada |
| CLI Codex | `turn/interrupt` (JSON-RPC); sem confirmação em 2 s → `killTree` no `runner` | sessão preservada quando o interrupt é aceito |
| CLI Claude (F7) | mensagem de interrupção do `stream-json` se existir na versão; senão `killTree` | idem |

Ferramenta em execução no momento do cancelamento: o broker cancela (escrita é atômica por rename;
processo vai por `killTree`) e o journal reconcilia (ADR-005). Texto parcial fica no log canônico
marcado `interrupted`. Meta: nenhuma nova chamada de ferramenta inicia 500 ms após o cancelamento;
árvore de processos encerrada em ≤ 2 s.

### D7. Retomada

Após reinício do app, a reconciliação do ADR-005 marca tarefas `running` como `interrupted` e, para
cada chamada com intenção sem commit no journal, restaura ou conclui e grava no log canônico um
**resultado sintético** `{ ok:false, code:'INTERRUPTED', reconciled:'rolled_back'|'completed' }`,
para o modelo ver a verdade. Retomar = novo turno a partir do log (D4). Para CLI, antes de usar
`resume`, o adapter confere o último `callId` conhecido pelo CLI contra o log; divergência → reidratar.

### D8. Medição de custo e tokens

- Uso vem do provedor (`source:'reported'`) quando existe: `usage` das APIs, contadores do Ollama,
  eventos de tokens do CLI. Sem isso, estimativa por tokenizador do modelo ou `chars/4`, marcada
  `estimated`.
- Preço: `packages/catalog/prices.json` versionado, com data e URL da fonte por modelo; custo =
  tokens × preço. `costClass:'subscription'` mostra tokens e "coberto pela assinatura", sem valor em
  dinheiro inventado; `local` mostra 0 e tempo de máquina.
- Orçamento por tarefa (S19, R4): antes de cada turno, a estimativa de entrada é comparada ao saldo;
  estouro → `BUDGET_EXCEEDED` antes de enviar. Custo por tarefa = soma dos `agent.usage` (G2).

### D9. Fallback e reconciliação

Política por tarefa: lista ordenada de runtimes permitidos, cada um com `costClass`, e orçamento. Só
erros com `retry:'elsewhere'` disparam fallback. Passos:
1. Encerrar o turno atual (D6).
2. Se houve escrita desde o último checkpoint da tarefa: comparar o hash atual de cada arquivo tocado
   com o `afterHash` do último `ToolResult` registrado; qualquer diferença ou intenção sem commit →
   `CONFLICT`, tarefa em `BLOCKED`, decisão do usuário (`PROVIDER_AUTH_MATRIX_V3` §6).
3. O runtime alternativo precisa estar na lista e não pode subir de classe de custo sem consentimento
   da tarefa (nunca `subscription`/`local` → `metered` automaticamente; com orçamento 0, `metered` nunca
   é escolhido).
4. O novo runtime recebe o log canônico (compactado se preciso) e uma nota de sistema: troca de
   provedor, motivo, checkpoint verificado.
5. `runtime.fallback` durável com motivo, de → para, `checkpointId`.
No MV-1 a lista tem um runtime só; o contrato existe e é testado com runtime simulado (S22 é F7).

### D10. Credencial e redação

- O valor da chave só existe: no cofre (`main`, DPAPI); num `lease` em memória do `agent-host` pelo
  tempo da execução, para o cabeçalho HTTP; ou na variável de ambiente do processo CLI quando o modo é
  chave de API, injetada pelo `runner` no `spawn`. Nunca em argv, prompt, log canônico, evento,
  auditoria, preview ou mensagem de erro.
- Todo processo tem o redator do M17: valores arrendados registrados por impressão digital no processo
  que os usa, mais os 8 formatos de segredo do T11 em todos. Erro de provedor é redigido antes de
  virar `RuntimeError.message`.
- Ambiente do CLI: o do ADR-002 D9 (construído do zero, nada herdado), com a exceção do diretório
  pessoal descrita em D5; a única credencial possível é a chave do modo API-key, por concessão (`secrets`).

### D11. Política de autenticação por família

| Família | O ARGON faz | O ARGON nunca faz |
|---|---|---|
| CLI delegado | detecta o binário instalado pelo usuário e a versão; consulta o estado de login **pelo próprio CLI**; para logar, mostra o comando oficial e pode abri-lo num terminal externo, onde o usuário age | ler `~/.claude/.credentials.json`, `~/.codex/auth.json`, keyring ou cookies de terceiros; copiar ou trocar o diretório de configuração do CLI; oferecer tela de login de claude.ai/ChatGPT dentro do ARGON; modificar ou empacotar o binário (até B-04 fechar); revender uso |
| SDK | (F7) chave de API do usuário via cofre | empacotar executável do SDK antes de ler os Commercial Terms |
| API HTTP | recebe a chave na janela `secret`, guarda no cofre, testa com a chamada mais barata e mostra o custo do teste antes | logar, enviar ao modelo, usar chave paga do próprio ARGON (gasto 0) |
| Local/compatível | aceita URL; loopback por padrão; TLS obrigatório fora de loopback | aceitar `http://` não-loopback; exigir conta |

Comuns: sessão expirada no meio do stream → `AUTH_EXPIRED`, tarefa pausa com checkpoint, nunca
fallback para API faturada; sem rotação de contas nem proxy que esconda origem. O CI falha se o código
contiver leitura dos caminhos de credencial de outros apps (teste do princípio 2 da matriz de auth).

### D12. O que entra no MV-1

- **Runtime HTTP: adapter OpenAI-compatível de Chat Completions (`packages/runtime-openai-compat`,
  núcleo mínimo do M14) contra Ollama local (P11)**, que é o caminho de evidência a custo zero, com
  tool calling nativo e histórico no cliente. Junto, o **adapter Anthropic Messages (M11, P06)**,
  coberto por testes de contrato com respostas gravadas e ligado ao vivo só com chave que o usuário
  informar; sem chave, seu teste ao vivo é `NOT_TESTED`, nunca pago pelo ARGON.
- **Runtime CLI: Codex via `codex app-server`** (P03, núcleo mínimo do M13), versão fixada na F0.6
  (0.169.0 hoje) e esquema gerado com `codex app-server generate-json-schema` versionado como
  artefato. Motivos: protocolo JSON-RPC documentado com esquema gerável; aprovações de ação nativa
  chegam ao cliente, que pode recusá-las; retomada por id de thread; configuração de MCP por execução.
  Uso restrito a desenvolvimento e teste, com o login do próprio usuário no binário que ele instalou,
  em PARANOID ou com consentimento registrado (D5); distribuir a integração continua bloqueado por B-04.
- **Claude Code `-p --output-format stream-json` fica para a F7**, como segundo CLI. Risco registrado:
  se `--bare` virar padrão de `-p`, o login de assinatura deixa de valer no modo headless; a única
  saída seria chave de API (faturada). Nesse caso, Claude Code com assinatura vira `UNSUPPORTED` para
  esse modo, o cartão do provedor diz isso, e o ARGON **não** troca para API sozinho. Há também uma
  tensão: `--bare` é justamente o que desliga hooks, plugins e instruções do usuário (bom para D5);
  a F0.6 deve registrar quais flags isolam o CLI sem `--bare`.
- Gemini: o CLI deixou de servir o público-alvo (C4); P04 fica PARTIAL e o caminho Google é a API
  (P08) na F7. Antigravity CLI e OpenCode (`P05`) só depois de revalidação na F7.
- SDK (P02, Claude Agent SDK): fora do MV-1; empacotar o executável depende dos Commercial Terms.
- Consequência de fase (resolve o achado A2): o núcleo de M13 (só Codex) e o núcleo de M14 (só
  OpenAI-compatível) passam para a F2; o restante de M12–M15 segue na F7.

## Alternativas consideradas

| Alternativa | Por que foi rejeitada |
|---|---|
| Estado da conversa no provedor/CLI | Ollama não tem estado; trocar de provedor perderia contexto (F-PRJ-06, S22); sessão de CLI pode sumir em atualização |
| Duas interfaces (uma para CLI, outra para API) | o supervisor teria dois loops e dois modelos de erro; o fallback entre famílias ficaria sem contrato |
| Servidor MCP por stdio com executável próprio do ARGON | exigiria um executável Node separado (o fuse `RunAsNode` está desligado) ou um binário nativo extra no instalador |
| Expor ferramentas ao CLI por PTY/texto | proibido pela moldura; texto do modelo não vira ação |
| Claude Code como CLI do MV-1 | risco `--bare` sem data, Commercial Terms para embutir, flags de restrição não verificadas |
| Anthropic API como único runtime HTTP do MV-1 | prova ao vivo exigiria gasto (D-17: R$ 0) |
| Claude Agent SDK como no Nexus | executa ferramentas nativas por padrão e o empacotamento depende de termos não lidos |
| Fallback automático entre quaisquer provedores | viola o princípio 3 (assinatura → faturada) e a reconciliação de escrita |

## Consequências

Boas: um loop e uma taxonomia de erro para as 4 famílias; trocar de modelo ou provedor no meio da
conversa não perde contexto; custo e uso por tarefa saem do mesmo evento; o MV-1 fecha G2 a custo
zero (Ollama + Codex com login do usuário); ferramentas do CLI passam pelo mesmo broker.

Ruins: reenviar histórico custa tokens (cache de prompt mitiga onde houver); reidratar sessão de CLI é
com perda, e isso é declarado; modelo local de 8 GB de VRAM tende a ter taxa baixa nas 20 tarefas de
referência (é medida, não meta); o endpoint MCP local é superfície nova e precisa de teste negativo
próprio; a matriz de módulos precisa mover os núcleos de M13/M14 para a F2.

## Requisitos e ameaças cobertos

F-AGT-01 (D4, D7), F-AGT-02 (D2), F-CHT-02 (D6), F-CHT-04 (ferramentas filtradas por modo + reverificação
no broker), F-PRJ-06 (log canônico), F-SET-01 (`probe`), F-SET-02 (D10), F-SET-03 (detecção de CLI),
S01, S02 e S28 (local de primeira classe, offline), S19 (D8), S22 (D9). Ameaças: T7 (texto não vira
ação; saída de ferramenta como dado), T11 e T20 (D10), T13 (endpoint MCP autenticado e sem `Origin`),
T18 (D5: PARANOID ou consentimento), T24 (ferramentas do CLI pelo broker), T21 (nada sai além da
chamada ao provedor escolhido). Módulos: M10, M11, M12, M13, M14, M15, M17.

## O que os spikes da F0 precisam provar para esta decisão se manter

- **F0.6 protocolo de CLI (Codex `app-server`, versão fixada):** esquema JSON gerado e versionado;
  streaming com primeiro delta ≤ 2 s p95 em 5 medições (F-AGT-02); `turn/interrupt` sem novo item em
  500 ms e árvore encerrada em ≤ 2 s após `killTree`; em 30 pedidos para usar shell, patch, leitura fora
  do projeto ou web nativos, **0 execuções** (todas recusadas ou inexistentes) e 0 servidores MCP do
  usuário listados; uma ferramenta do endpoint MCP do ARGON chamada com sucesso; sem token → 401, com
  `Origin` → recusada, após o fim da execução → conexão recusada; retomada por thread após reiniciar o
  processo responde a um fato do turno 1; logout simulado vira `AUTH_REQUIRED`. Registrar também, para
  `claude` 2.1.325, se `--bare` já é padrão em `-p` e quais flags desligam ferramentas, MCP do usuário
  e hooks. Se a recusa de ação nativa não for provável no Codex, `nativeToolsDisableable` fica
  `unproven`, o consentimento declara isso (D5) e o G2 registra a limitação.
- **F0.4:** após `kill -9` com chamada em voo, o log canônico recebe o resultado sintético
  `INTERRUPTED` com `reconciled` correto em 20 de 20 execuções.
- **F0.5:** o processo do CLI roda dentro do Job Object do `runner` e não sobrevive ao `runner`
  (0 órfãos em 10 quedas forçadas).
- **F0.7:** sobrecarga do supervisor por chamada de ferramenta (runtime simulado, sem rede)
  ≤ 20 ms p95; contagem de tokens do Ollama igual à do log canônico em 5 de 5 turnos.

## Em aberto / riscos

| Item | Dono | Prazo |
|---|---|---|
| Parecer sobre termos dos CLIs para distribuição (B-04) | proprietário | antes da F12; não bloqueia F0–F7 em uso local |
| Adapters Claude Code, Antigravity/Gemini, OpenCode, SDK P02, Responses (M12) | arquiteto da F7 | revalidação no início da F7 |
| Modo sem armazenamento + raciocínio cifrado no OpenAI Responses | construtor do M12 | F7 |
| Tabela de preços inicial e fonte por modelo | construtor do M15 mínimo | F2 |
| Mover núcleos de M13/M14 para F2 na matriz e no gerador | orquestrador | antes da F1 |
| Exceção de ambiente (diretório pessoal real) para `agent.delegated` com consentimento no host | autor do ADR-002 | revisão da F0.1 |

Riscos: R1 (`--bare` padrão; termos); protocolo do `codex app-server` mudar entre versões (fixar versão
e testar o esquema no CI); modelo local fraco demais para `build`; o CLI ler arquivos do usuário fora
do projeto mesmo com ações nativas recusadas (L8, declarado na UI; só PARANOID contém).

## Reversibilidade

Alta para escolhas de adapter (trocar Codex por Claude Code no MV-1 é trocar um pacote atrás da mesma
interface). Média para o log canônico como verdade: mudar para estado no provedor depois exigiria
migrar dados e quebraria o fallback. Baixa para as regras de autenticação: são princípios aprovados
(D-03) e só mudam por decisão do proprietário.
