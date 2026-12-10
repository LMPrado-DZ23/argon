(node:38320) [DEP0190] DeprecationWarning: Passing args to a child process with shell option true can lead to security vulnerabilities, as the arguments are not escaped, only concatenated.
(Use `node --trace-deprecation ...` to show where the warning was created)
[codex] Starting Codex task thread.
[codex] Thread ready (01a26086-3eed-7663-8c1f-052c3f61bb85).
[codex] Turn started (01a26086-56b5-7fe3-841b-67db61406dd7).
[codex] Assistant message captured: Vou conferir primeiro as regras locais e o contexto compartilhado exigido, depois comparar os...
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "Get-Content -L...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "Get-Content -L... (exit 0)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "Get-Content -L...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "Get-Content -L... (exit 0)
[codex] Assistant message captured: As referências do ARGON estão no checkout solicitado. O índice compartilhado não lista uma pa...
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rtk rg -n \"AR...
[codex] Command failed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rtk rg -n \"AR... (exit 1)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rg -n \"ARGON|...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rg -n \"ARGON|... (exit 0)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$files = @('"'...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$files = @('"'... (exit 0)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rg -n \"F0\\.[...
[codex] Command failed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rg -n \"F0\\.[... (exit 1)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rg -n \"F0\\.[...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "rg -n \"F0\\.[... (exit 0)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$sel=@(@('"'do...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$sel=@(@('"'do... (exit 0)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$sel=@(@('"'au...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$sel=@(@('"'au... (exit 0)
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "Get-Content -L...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command "Get-Content -L... (exit 0)
[codex] Searching:
[codex] Running command: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$sel=@(@('"'do...
[codex] Command completed: "C:\\Users\\lmpra\\AppData\\Local\\Microsoft\\WindowsApps\\pwsh.exe" -Command '$sel=@(@('"'do... (exit 0)
[codex] Assistant message captured: # Revisão adversarial dos ADRs ARGON **Veredito geral: reprovado para aceite na F0.1.** Há co...
[codex] Turn completion inferred after the main thread finished and subagent work drained.
# Revisão adversarial dos ADRs ARGON

**Veredito geral: reprovado para aceite na F0.1.** Há contratos incompatíveis entre documentos e decisões de segurança que ainda dependem de provas ou de decisão do proprietário. As cinco ADRs continuam marcadas como propostas; esta revisão não executou spikes nem validações no Electron.

**Modalidade:** auto-revisão. O pedido foi por revisão independente, mas não houve revisão por um segundo agente. A leitura foi somente dos documentos e do estado local. `rtk` não funcionou nesta sessão por erro ao localizar a configuração do Claude; usei `rg`, PowerShell e `git` diretamente. O checkout estava na branch `argon/f0`, commit `24d5615`; o status mostrou `docs/adr/REVISAO-CODEX-ADRS.md` não rastreado. Não o li nem alterei.

## 1. Contradições entre os ADRs

- **Bloqueador — outbox/eventos duráveis sem tabela ou contrato no ADR-005.** O ADR-001 exige eventos duráveis gravados na mesma transação do estado, com outbox e `seq` monotônico por stream. Seu próprio item em aberto reconhece que o ADR-005 só prevê cursor sobre `journal.seq`/`conversation_turn`. O ADR-005 define o journal por `op_id`, mas não fornece a outbox de eventos requerida. Sem isso, não há como garantir o replay e a durabilidade descritos.  
  **Correção proposta:** definir tabela, sequência por stream, transação de gravação e API de replay no ADR-005; alinhar snapshot/cursor do ADR-001 ao esquema decidido.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:191), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:341), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:80).

- **Bloqueador — processo dono do banco não é consistente.** O ADR-001 põe o `core` em `utilityProcess`, hospeda nele o dispatcher/broker e proíbe o `main` de abrir SQLite. Já o gate de ABI do ADR-005 exige carregar o binding “dentro do main do Electron”, enquanto o ADR-005 diz que o banco e blob store acompanham o processo do broker. Não fica definido se “main” significa processo principal do Electron ou processo principal da lógica.  
  **Correção proposta:** nomear explicitamente o processo que abre cada banco e executar o gate de ABI nele, não em outro processo.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:28), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:38), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:22), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:25).

- **Bloqueador — códigos de erro divergem e não há união coerente demonstrada.** O ADR-001 enumera `ISOLATION_UNAVAILABLE`, `PROCESS_UNAVAILABLE` e outros em `ErrorCode`, mas também remete a `BLOCKED_*` e `PATH_*`. O ADR-002 usa `ISOLATION_UNAVAILABLE` para mecanismo indisponível, mas também retorna `BLOCKED_PROFILE` e `BLOCKED_BACKEND_UNAVAILABLE` como resultados de bloqueio. O ADR-003 declara que seus códigos “estendem” `ErrorCode`; porém um `z.enum` fechado não se estende implicitamente. O `ToolErrorCode` também é um segundo vocabulário sem mapeamento explícito para o envelope RPC.  
  **Correção proposta:** criar um único registro de códigos com distinção documentada entre erro RPC, erro do runtime e erro de ferramenta, e testes de serialização/mapeamento.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:105), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:110), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:231), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:82), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:223), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:93), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:102).

- **Bloqueador — `exec_record` exige sempre `tool_call_id`, embora serviços não tenham chamada de ferramenta.** O esquema do ADR-005 usa `tool_call_id` como chave primária e FK obrigatória. ADR-002 pede `run_id` próprio sem `tool_call_id`; ADR-004 repete o pedido para serviços iniciados pelo usuário. O esquema não os atende.  
  **Correção proposta:** modelar identidade de execução independente e vínculo opcional com `tool_call_id`; especificar unicidade, FK e reconciliação de serviços.  
  **Evidência:** [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:231), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:346), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:123), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:329), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:103).

- **Bloqueador — exceção para o diretório pessoal do CLI contradiz o ambiente isolado.** O ADR-002 fornece `USERPROFILE`, `HOME`, `APPDATA` e `LOCALAPPDATA` do sandbox. O ADR-003 exige o diretório pessoal real para autenticação do CLI no host, mas apenas diz que a exceção será fechada com ADR-002; o ADR-002 ainda não especifica essa exceção. Isso pode expor credenciais/configuração do usuário ao CLI delegado.  
  **Correção proposta:** decidir e documentar uma exceção mínima, caminhos exatos, permissões somente leitura necessárias, consentimento, modo PARANOID e teste de que o CLI não consegue acessar outros arquivos pessoais.  
  **Evidência:** [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:179), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:156), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:158), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:320).

- **Obrigatório — granularidade e nomenclatura de `seq` não fechadas.** O ADR-001 requer `seq` por stream tanto para eventos duráveis quanto para efêmeros. O journal do ADR-005 tem `seq` global por banco, e `conversation_turn` tem `seq` por tarefa. Não há regra de derivação nem cursor que ligue esses domínios.  
  **Correção proposta:** definir se a sequência do stream é independente, como é atribuída sob concorrência e como o snapshot reporta um cursor consistente.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:178), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:194), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:69), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:80).

- **Obrigatório — a superfície dos erros de isolamento não está uniforme.** O ADR-002 apresenta `ISOLATION_UNAVAILABLE` quando falta o mecanismo; o ADR-001 também usa esse erro quando a autoverificação do `agent-host` falha, e o dispatcher pode devolver `TRUST_REQUIRED` ou `BLOCKED_*`. Falta definir qual código chega à UI e qual evento é gravado para cada causa.  
  **Correção proposta:** registrar uma tabela causa → código estável → evento → ação/remédio da UI.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:51), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:243), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:82).

## 2. Furos e riscos de segurança

- **Bloqueador — MCP local é alcançável por outros processos locais; o token não prova isolamento por processo.** O servidor escuta em `127.0.0.1` e usa token em variável de ambiente do CLI. Isso o torna alcançável por qualquer processo que consiga conectar ao loopback; `Host` pode ser definido por clientes não-browser e rejeitar `Origin` não autentica um processo local. O documento não prova proteção contra leitura do ambiente/inspeção de processo por outro processo sob o mesmo usuário. O bloqueio de `Origin` ajuda contra algumas requisições de navegador, mas não demonstra inacessibilidade a uma página maliciosa do preview em todos os cenários de navegador nem a um processo local hostil.  
  **Correção proposta:** especificar ameaça local, reduzir exposição com endpoint por execução e token de curta duração, validar `Host`/`Origin` e método, impedir acesso do preview por prova negativa no Electron e testar um cliente local sem token/com token inválido e um processo concorrente. Se o modelo de ameaça incluir processo do mesmo usuário, o segredo em env não é controle suficiente por si só.  
  **Evidência:** [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:137), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:140), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:171), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:170).

- **Obrigatório — `--permission` em `utilityProcess` segue não provado em Electron 45.** O ADR reconhece o risco e condiciona a decisão ao F0.5. A documentação oficial atual do Electron descreve `utilityProcess.fork` com `execArgv`, e a documentação atual do Node descreve `--permission`; isso sustenta que há um mecanismo para passar argumentos e um modelo de permissões do Node. **Não prova** que o runtime embutido no Electron 45 usado pelo projeto seja compatível, que a flag e as permissões se comportem como esperado nessa versão específica, nem que o teste no processo empacotado passe. A confiança na API é moderada; na configuração exata do ARGON, baixa até o spike.  
  **Correção proposta:** executar F0.5 contra o Electron 45 empacotado, registrar `process.versions`, `execArgv`, `permission.has` e negações de leitura/escrita/child/worker/addon; tratar o Node Permission Model como camada adicional, não como fronteira de SO.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:51), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:67), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:325), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:328). [Documentação oficial do Electron](https://www.electronjs.org/docs/latest/api/utility-process), [documentação oficial do Node.js](https://nodejs.org/api/permissions.html).

- **Observação — uma `MessagePort` por janela não equivale a autenticação contra XSS nessa janela.** A identidade da porta vinculada à janela e a ausência de porta/preload no preview são controles úteis. Ainda assim, um XSS no renderer shell pode chamar os métodos disponibilizados pelo preload daquela janela. O documento depende dos grants de capability, mas não demonstra a cobertura completa por método e por principal; além disso, o teste de `ipcMain.eventNames()` vazio não testa permissões do broker.  
  **Correção proposta:** assegurar que XSS na shell só obtenha os grants mínimos e testar cada método com concessão e negação; testar navegação/reload e ciclo de vida da porta.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:80), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:85), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:142), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:161).

- **Bloqueador — janela CAS entre verificação e rename aceita perda silenciosa.** O ADR-005 reconhece que uma edição externa entre W6 e W7 pode ser perdida sem rastro e estipula taxa-alvo menor que 1 ms; só encaminha `ReplaceFileW` se houver perdas em mais de 10.000 tentativas. Isso não atende um requisito adversarial de não sobrescrever alterações externas silenciosamente. A troca do alvo por link no path jail está desenhada para operar por handles, mas a implementação depende de chamadas nativas específicas e do spike; não é evidência de que a escrita atômica e o path jail estejam protegidos no produto.  
  **Correção proposta:** não aceitar perda silenciosa como tolerância; adotar operação atômica que compare/substitua o objeto com segurança ou abortar diante de qualquer conflito detectado. Executar a corrida adversarial e exigir zero sobrescritas silenciosas.  
  **Evidência:** [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:126), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:132), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:145), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:153), [Threat Model](auditoria/ARGON_THREAT_MODEL_V3.md:49).

- **Obrigatório — BALANCED altera a semântica de rede sem aprovação registrada.** O threat model define allowlist por projeto para BALANCED. O ADR-002 deixa o servidor do projeto sem saída de rede e limita allowlist ao navegador do preview, reconhecendo que diverge do modelo. É possível que essa decisão seja mais segura, mas muda compatibilidade de projetos que fazem chamadas externas em SSR/API. Os documentos não mostram aprovação do proprietário.  
  **Correção proposta:** registrar a decisão de produto e atualizar o threat model, ou implementar a allowlist de saída no BALANCED. Documentar a UX e a forma de declarar indisponibilidade.  
  **Evidência:** [Threat Model](auditoria/ARGON_THREAT_MODEL_V3.md:35), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:78), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:80), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:272).

- **Observação — Docker Desktop como PARANOID é uma escolha plausível, mas ainda candidata e com risco de limite compartilhado.** O ADR atribui `container` a PARANOID, mas classifica a disponibilidade observada como candidata principal, não como isolamento testado. O threat model também declara que o CLI delegado tem permissões próprias e que isolamento Windows forte requer container/AppContainer; o ADR-002 registra risco de kernel compartilhado com outras distros WSL. Portanto, “PARANOID” deve ser entendido como perfil/garantia documentada e testada, não como sinônimo automático de contenção absoluta.  
  **Correção proposta:** preservar as limitações na UI e no `LayerReport`, completar F0.5 e explicitar o que Docker Desktop não protege, incluindo daemon, volumes montados e kernel.  
  **Evidência:** [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:26), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:44), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:250), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:347), [Threat Model](auditoria/ARGON_THREAT_MODEL_V3.md:78).

- **Observação — DPAPI/safeStorage no main protege o segredo em repouso, mas não define limites de recuperação e acesso do mesmo usuário.** Guardar o cofre no `main` e não entregar a chave a outros processos é consistente com a separação de processos. Os documentos não especificam ACL da chave embrulhada, cópia/backup, recuperação ou comportamento sob malware executado como o próprio usuário.  
  **Correção proposta:** registrar o modelo de ameaça para credenciais locais, ACL e ciclo de vida da chave, e testar redação e revogação nos processos efetivamente usados.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:28), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:188), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:31), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:183).

## 3. Decisões e spikes ainda não verificáveis

- **Bloqueador — contagens de F0.3/F0.4 não estão alinhadas.** O ADR-001 menciona 30 payloads no jail e 20 interrupções no F0.4. O ADR-002 prescreve 30 payloads repetidos três vezes em cada volume e o ADR-005 prescreve 28 pontos × 50, mais 500 interrupções aleatórias, entre outros cenários. Os planos não dizem se os 20 ensaios do ADR-001 são subconjunto, execução preliminar ou requisito duplicado.  
  **Correção proposta:** consolidar um roteiro único de spike e definir quais critérios são gates e quais são cobertura adicional.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:322), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:323), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:309), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:233), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:246).

- **Obrigatório — 1.400 interrupções do F0.4 têm número não justificado.** O requisito está definido como mínimo, mas não há justificativa de cobertura, duração máxima esperada ou critério de parada. Repetir 50 vezes em cada um de 28 pontos pode revelar erros de recuperação, mas não prova cobertura de todos os estados possíveis; uma falha já reprova o spike.  
  **Correção proposta:** mapear cada ponto a estados alcançáveis e falhas que pretende detectar, estimar tempo de execução, fixar sementes/reprodutibilidade e justificar as repetições por ponto. Manter os ensaios determinísticos e adversariais críticos mesmo se o número for ajustado.  
  **Evidência:** [ADR-005](docs/adr/ADR-005-estado-e-journal.md:232), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:246).

- **Obrigatório — métricas com cinco amostras não sustentam p95 confiável.** F0.7 mede latência/RAM com cinco medições e reporta mediana e p95; com cinco valores, percentil 95 depende de interpolação e não representa uma cauda estatística robusta. F0.2 também tem cinco medições em alguns critérios.  
  **Correção proposta:** marcar os números como smoke/provisórios ou aumentar amostras e especificar aquecimento, repetibilidade, configuração do host e cálculo do percentil.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:328), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:304), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:312).

- **Obrigatório — há decisões sem dono antes de F1/F2.** Permanecem em aberto a exceção do home do CLI, atualização de matriz/gerador, mudança de escopo dos módulos, operação CAS nativa, padrões de retenção e aprovação dos limites. Algumas têm proprietário, outras atribuem a um papel genérico sem confirmar responsável; os limites e retenção dependem de decisão do proprietário antes de F2.  
  **Correção proposta:** converter cada item em decisão explícita com responsável identificado, data/gate e evidência exigida; bloquear abertura da fase quando decisão necessária estiver pendente.  
  **Evidência:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:339), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:320), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:254), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:257).

- **Observação — alguns spikes testam uma configuração mais restrita que o uso descrito, ou deixam a aceitação ampla.** F0.5 aceita backend indisponível como resultado do spike, mas não define qual backend precisa estar disponível para G1/G2. F0.6 testa Codex e coleta informações sobre Claude, enquanto o gate G2 pede uma CLI por protocolo; não há equivalência demonstrada entre “Codex `app-server`” e essa obrigação sem a execução do spike.  
  **Correção proposta:** separar “spike documentado” de “capacidade necessária no G2”, fixar a versão exata do CLI e exigir uma decisão explícita caso o protocolo não passe.  
  **Evidência:** [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:330), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:294), [REVALIDACAO](docs/goal/REVALIDACAO.md:61), [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:39).

## 4. Coerência com G1/G2 e variação de escopo da F2

- **Bloqueador — os ADRs propõem critérios, mas não fecham G1.** G1 exige seis spikes executados com logs, revisão de cinco ADRs, auditoria de licenças dos 18 repositórios, dependências externas documentadas, ameaças T1–T24 com testes desenhados e metas provisórias. Os ADRs descrevem vários testes, mas não são prova de execução nem fecham todos os itens do gate.  
  **Correção proposta:** tratar o resultado desta revisão como insumo, corrigir contratos, executar os seis spikes e reunir as evidências listadas pelo gate antes de marcar PLAN_READY.  
  **Evidência:** [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:14), [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:19), [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:21), [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:25).

- **Bloqueador — F2/G2 exige capacidades não cobertas apenas pela proposta dos ADRs.** G2 pede projeto criar/importar/abrir/remover, 100% dos métodos RPC com schema/capability, broker fs/busca/exec com checkpoints/journal, quatro modos provados, duas famílias de runtime incluindo CLI por protocolo, 20 tarefas de referência, suíte de path sem escape, cancelamento com kill, custo exibido e testes T1–T4/T11/T13. O ADR-004 move um preview mínimo para F2 e o ADR-003 move o núcleo M13/M14; isso não fornece evidência dos demais itens, nem altera formalmente os artefatos de planejamento.  
  **Correção proposta:** criar matriz G2 requisito → módulo → teste executável → evidência, sincronizada com a matriz de módulos e a rastreabilidade.  
  **Evidência:** [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:31), [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:35), [RELEASE_GATES](auditoria/ARGON_RELEASE_GATES.md:44), [handoff](docs/handoff/09-10-modulos-contratos-requisitos.md:404).

- **Obrigatório — mudança de escopo de F2 não pode ser comparada com o limite de 20% ainda.** O ADR-004 propõe antecipar requisitos de preview e um mínimo de M27/M29/M25; o ADR-003 antecipa os núcleos de M13/M14. O plano prevê que F0 possa alterar fases seguintes em até 20% ([Plano §2.4](auditoria/ARGON_PLANO_MASTER_V3.2_FINAL.txt:171)) e estima F2 em 30–40 dev-dias ([Plano §2.2](auditoria/ARGON_PLANO_MASTER_V3.2_FINAL.txt:140)); porém não estima separadamente o trabalho transferido nem registra a linha de base de F2. **Não é possível afirmar com evidência que ultrapassa 20%, nem que fica dentro.** A antecipação expande o escopo definido para a fase; o tamanho dessa expansão não foi quantificado.  
  **Correção proposta:** estimar cada capacidade transferida e seu custo líquido em F2, documentar dependências e comparar com a linha de base antes de reclassificar fases.  
  **Evidência:** [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:256), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:231), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:258), [Plano](auditoria/ARGON_PLANO_MASTER_V3.2_FINAL.txt:171).

- **Obrigatório — a proposta de mover requisitos de preview depende de alterações não aplicadas.** O ADR-004 declara que as correções em matrizes, release gates, Goal Master e Preview Engine são propostas e não foram aplicadas. Enquanto as fontes oficiais de planejamento mantiverem requisitos de preview em F3, a F2 descrita nos ADRs e os gates não terão uma única referência.  
  **Correção proposta:** após aprovação de escopo, atualizar as fontes canônicas e executar a validação de consistência do plano.  
  **Evidência:** [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:257), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:268), [handoff](docs/handoff/09-10-modulos-contratos-requisitos.md:394), [handoff](docs/handoff/09-10-modulos-contratos-requisitos.md:404).

## 5. Impacto da base Next.js existente

Com base no contexto informado pelo proprietário — fork existente Next.js com servidor, worker durável, identidade e Postgres — os custos principais são:

- **ADR-001:** substitui a premissa de iniciar um monorepo desktop com React/Vite, processos e contratos novos. A integração terá de encaixar o gateway Electron e seus `utilityProcess` ao ciclo de vida e aos contratos do servidor/worker existentes. Também será necessário decidir quais identidades e operações pertencem ao desktop e quais dependem da identidade do app atual.  
  **Evidência da premissa desktop nova:** [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:62), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:74), [ADR-001](docs/adr/ADR-001-processos-e-rpc.md:266).

- **ADR-002:** o jail local, o perfil por projeto e o broker não podem ser confundidos com os limites já existentes de servidor/worker. A implantação do servidor, permissões de filesystem, processo do worker e egress precisam ser mapeados para o modelo de ameaça local. A identidade existente não prova isolamento local, nem o inverso.  
  **Evidência:** [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:35), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:54), [ADR-002](docs/adr/ADR-002-isolamento-e-perfis.md:159).

- **ADR-003:** CLI delegado e runtimes terão que coexistir com identidade e sessões do app existente. O contrato não define se a autenticação atual será reutilizada, se haverá sessão de desktop separada ou como logout/expiração se propagam entre servidor, worker e app desktop.  
  **Evidência:** [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:109), [ADR-003](docs/adr/ADR-003-contrato-de-runtime.md:221).

- **ADR-004:** preview de Vite/Next está previsto, mas a base Next já tem servidor; iniciar uma instância de projeto, detectar sua porta/saúde e evitar colisões com o servidor do produto exige separar claramente o servidor do ARGON dos servidores de projetos. A implementação inicial apenas de Vite pode não representar o caminho de execução Next já existente.  
  **Evidência:** [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:106), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:139), [ADR-004](docs/adr/ADR-004-preview-multi-servico.md:231).

- **ADR-005:** a proposta usa SQLite global e por projeto para o estado local. Com Postgres e worker durável já existentes, é preciso decidir fonte da verdade, sincronização, migração e o que permanece local/offline. Não há definição para consistência entre journal/checkpoint local e estado de servidor ou trabalho em fila no worker.  
  **Evidência:** [ADR-005](docs/adr/ADR-005-estado-e-journal.md:27), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:34), [ADR-005](docs/adr/ADR-005-estado-e-journal.md:186).

Esses pontos são impactos derivados do contexto fornecido, não afirmações de que o código atual foi inspecionado. **Não propõem reescrever os ADRs.**

## Veredito por ADR

| ADR | Veredito | Razão principal |
|---|---|---|
| ADR-001 — processos e RPC | **Reprovado** | outbox ausente no ADR-005, erros sem registro único e conflito de processo/banco |
| ADR-002 — isolamento e perfis | **Reprovado** | exceção do home do CLI não fechada e mudança de egress BALANCED sem decisão registrada |
| ADR-003 — contrato de runtime | **Reprovado** | endpoint MCP local com token em env sem prova contra acesso local e erros “extensíveis” sem união definida |
| ADR-004 — preview multi-serviço | **Aprovado com ressalva** | desenho e fase mínima explicitados, mas alterações de planejamento não aplicadas e contratos de execução ainda dependem dos ADRs 002/005 |
| ADR-005 — estado e journal | **Reprovado** | `exec_record` incompatível com serviços, outbox ausente e CAS que admite perda externa silenciosa |

## Bloqueadores e Obrigatórios

- **Bloqueador** — outbox/eventos duráveis ausentes no ADR-005; [ADR-001:191–193](docs/adr/ADR-001-processos-e-rpc.md:191), [ADR-001:341](docs/adr/ADR-001-processos-e-rpc.md:341), [ADR-005:80–82](docs/adr/ADR-005-estado-e-journal.md:80).
- **Bloqueador** — processo do SQLite/broker não definido de forma consistente; [ADR-001:28](docs/adr/ADR-001-processos-e-rpc.md:28), [ADR-001:38](docs/adr/ADR-001-processos-e-rpc.md:38), [ADR-005:22–25](docs/adr/ADR-005-estado-e-journal.md:22).
- **Bloqueador** — registro e mapeamento de códigos de erro incompatíveis; [ADR-001:105–113](docs/adr/ADR-001-processos-e-rpc.md:105), [ADR-001:231–234](docs/adr/ADR-001-processos-e-rpc.md:231), [ADR-002:223–228](docs/adr/ADR-002-isolamento-e-perfis.md:223), [ADR-003:93–107](docs/adr/ADR-003-contrato-de-runtime.md:93).
- **Bloqueador** — `exec_record` não comporta serviços sem `tool_call_id`; [ADR-002:346](docs/adr/ADR-002-isolamento-e-perfis.md:346), [ADR-004:329](docs/adr/ADR-004-preview-multi-servico.md:329), [ADR-005:103–105](docs/adr/ADR-005-estado-e-journal.md:103).
- **Bloqueador** — home real do CLI delegado sem especificação de isolamento; [ADR-002:179–183](docs/adr/ADR-002-isolamento-e-perfis.md:179), [ADR-003:156–159](docs/adr/ADR-003-contrato-de-runtime.md:156), [ADR-003:320](docs/adr/ADR-003-contrato-de-runtime.md:320).
- **Bloqueador** — MCP localhost alcançável por processos locais, token em ambiente sem prova contra inspeção local; [ADR-003:137–152](docs/adr/ADR-003-contrato-de-runtime.md:137).
- **Bloqueador** — janela CAS W6–W7 permite perda silenciosa de edição externa; [ADR-005:145–153](docs/adr/ADR-005-estado-e-journal.md:145).
- **Bloqueador** — F0.3/F0.4 têm contagens e escopo de testes sem consolidação; [ADR-001:322–327](docs/adr/ADR-001-processos-e-rpc.md:322), [ADR-002:309–313](docs/adr/ADR-002-isolamento-e-perfis.md:309), [ADR-005:233–246](docs/adr/ADR-005-estado-e-journal.md:233).
- **Bloqueador** — G1 não pode ser fechado apenas pela proposta dos ADRs; faltam execuções e evidências dos demais itens; [RELEASE_GATES:14–28](auditoria/ARGON_RELEASE_GATES.md:14).
- **Bloqueador** — G2 possui requisitos para além das propostas de preview/runtime; [RELEASE_GATES:31–44](auditoria/ARGON_RELEASE_GATES.md:31).
- **Obrigatório** — BALANCED diverge do threat model sem decisão do proprietário registrada; [Threat Model:35](auditoria/ARGON_THREAT_MODEL_V3.md:35), [ADR-002:78–80](docs/adr/ADR-002-isolamento-e-perfis.md:78), [ADR-002:272–274](docs/adr/ADR-002-isolamento-e-perfis.md:272).
- **Obrigatório** — provar `--permission` no Electron 45 empacotado; [ADR-001:67–68](docs/adr/ADR-001-processos-e-rpc.md:67), [ADR-001:325–327](docs/adr/ADR-001-processos-e-rpc.md:325).
- **Obrigatório** — justificar cobertura e custo de 1.400 kills do F0.4; [ADR-005:232–247](docs/adr/ADR-005-estado-e-journal.md:232).
- **Obrigatório** — revisar uso de p95 com cinco amostras; [ADR-001:328–330](docs/adr/ADR-001-processos-e-rpc.md:328), [ADR-004:304–315](docs/adr/ADR-004-preview-multi-servico.md:304).
- **Obrigatório** — quantificar o esforço movido para F2 antes de alegar variação menor que 20%; [ADR-003:256–257](docs/adr/ADR-003-contrato-de-runtime.md:256), [ADR-004:258–268](docs/adr/ADR-004-preview-multi-servico.md:258), [Plano:171](auditoria/ARGON_PLANO_MASTER_V3.2_FINAL.txt:171).
- **Obrigatório** — atualizar fontes canônicas de fases após a decisão do proprietário; [ADR-004:257–268](docs/adr/ADR-004-preview-multi-servico.md:257).
- **Obrigatório** — fechar responsáveis e decisões pendentes antes dos gates relevantes; [ADR-003:320](docs/adr/ADR-003-contrato-de-runtime.md:320), [ADR-005:254–261](docs/adr/ADR-005-estado-e-journal.md:254).

**Status da revisão: PARTIAL.** As afirmações sobre os documentos e números de linha foram conferidas no checkout. Electron 45 com `--permission`, isolamento do MCP/preview, CAS sob concorrência e todos os critérios de spike permanecem **NOT_TESTED** nesta revisão.
