# DECISOES — ARGON

Formato: uma secao por decisao. Decisao tecnica rotineira e registrada aqui, nao perguntada.
Decisao do proprietario entra com `status: pendente` ate resposta.

## D-01 — Paridade como piso, superioridade como teto
- data: 2026-12-09
- status: aprovada
- escolha: nenhuma funcionalidade do Nexus sai do escopo; superioridade e medida por benchmark.
- reversivel: nao

## D-02 — Clean room
- data: 2026-12-09
- status: aprovada
- escolha: nao copiar codigo, prompt, marca ou asset do Nexus.
- reversivel: nao

## D-03 — 30 alvos de inferencia em 4 camadas de autenticacao
- data: 2026-12-09
- status: aprovada
- escolha: 4 CLIs delegados + 1 SDK + 25 endpoints; delega ao CLI oficial; nunca le credencial alheia.
- reversivel: nao

## D-04 — Supabase obrigatorio (26 capacidades)
- data: 2026-12-09
- status: aprovada

## D-05 — Isolamento em 8 camadas com fail-closed
- data: 2026-12-09
- status: aprovada
- escolha: sem sandbox exigido, a operacao e bloqueada; perfil menos restritivo exige autorizacao.

## D-06 — Seis gates, com metas absolutas separadas de superioridade
- data: 2026-12-09
- status: aprovada

## D-07 — MV-1 ao fim de F2
- data: 2026-12-09
- status: aprovada

## D-08 — Execucao continua F0..F12 na retomada
- data: 2026-12-09
- status: aprovada
- escolha: sem aprovacao por fase; so custo, credencial, producao, publicacao, comercial.

## D-09 — Painel administrativo fora do cliente
- data: 2026-12-09
- status: aprovada

## D-10 — Projeto congelado em PLANNING_COMPLETE — ON_HOLD
- data: 2026-12-09
- status: aprovada
- escolha: nao iniciar F0 ate autorizacao explicita.
- reversivel: sim (basta autorizar)

## D-11 — Revalidar validade na retomada
- data: 2026-12-09
- status: aprovada
- escolha: versoes, licencas, APIs e autenticacoes antes de qualquer codigo.

## D-12 — PARTE 0 executada; transicao ON_HOLD -> IN_PROGRESS
- data: 2026-12-10T11:36:38-03:00
- autor: claude (orquestrador), sessao Claude Code
- origem: mensagem propria do proprietario no chat, posterior ao congelamento
- status: aprovada (supersede D-10)
- P0.1 autorizacao: OK — mensagem do proprietario manda seguir o plano e o goal da pasta e
  autoriza "4 agentes ou mais na construcao". Ressalva: nao cita "ARGON"/"F0" pelo nome;
  a pasta so contem o ARGON. Interpretacao do executor, declarada ao proprietario.
- P0.2 integridade: OK — `python -I painel/verificar-integridade.py` -> "84 arquivos verificados, 0 problema(s)" (antes de qualquer alteracao)
- P0.3 versao autoritativa: OK — Plano e Goal Master V3.2 presentes; V3.0/V3.1 so rastreabilidade
- P0.4 ambiente/repo: OK — Windows 11 Pro 10.0.26300 x64; repo git local criado em argon/;
  baseline 75b9c00 em main; branch de trabalho argon/f0; worktree limpo
- P0.5 ferramentas: OK — node v26.13.0, pnpm 12.16.1, npm 11.20.0, git 2.56.0, python 3.13.17,
  docker 29.10.1, WSL2 (Ubuntu) — todas executadas nesta sessao
- P0.6 revalidacao: em docs/goal/REVALIDACAO.md (PARTE 1)
- P0.7 dinheiro: OK — limites gravados em GOAL_STATE.spend_limits (0 / false / false / false)
- reversivel: sim

## D-13 — Repositorio: git local, sem push
- data: 2026-12-10
- questao: o proprietario informou github.com/LMPrado-DZ23/open-lovable (fork PUBLICO de firecrawl/open-lovable)
- opcoes: A) git local sem remote · B) push para o fork publico
- escolha: A
- justificativa: publicacao externa exige aprovacao (Goal §4); o planejamento contem a auditoria
  do Nexus e nao deve ir a repo publico sem decisao explicita. argon-recon/ (binarios do Nexus)
  fica fora do repositorio.
- status: push pendente de decisao do proprietario
- reversivel: sim

## D-14 — Delegacao por complexidade (instrucao do proprietario)
- data: 2026-12-10
- escolha: Opus para arquitetura/seguranca/isolamento; Sonnet para spikes de implementacao e
  revisao; Haiku para coleta mecanica (versoes, inventario). Revisao cruzada por provedor
  diferente quando disponivel (DeepSeek/Codex/Gemini), conforme ORCHESTRATION_POLICY §3.

## D-15 — Autorizacao volta a PENDENTE; D-12 superada em parte
- data: 2026-12-10T12:10:00-03:00
- autor: claude (orquestrador)
- origem: o proprietario colou o "ARGON — Goal Mestre de Transferencia, Reconstrucao e Desenvolvimento"
  (GOAL-MESTRE-TRANSFERENCIA.md), que diz: o proprio prompt NAO autoriza implementar; exige
  mensagem explicita e posterior; ate la, PLANNING_COMPLETE — ON_HOLD e primeira entrega = auditoria + handoff.
- escolha: authorization.granted = false (status PENDENTE_DE_CONFIRMACAO). A interpretacao de D-12 era
  do executor e foi precipitada diante do texto novo. Nenhum codigo de produto foi escrito e nenhuma
  dependencia foi instalada entre D-12 e D-15 (so git local, estado e revalidacao somente-leitura).
- o que segue valido de D-12: P0.2..P0.5 e P0.7 (integridade, versao, ambiente, ferramentas, limites).
- reversivel: sim (basta a mensagem explicita do proprietario)

## D-16 — Estrategia de codigo: Open Lovable como ponto de partida (supera D-13 em parte)
- data: 2026-12-10
- origem: Goal Mestre de Transferencia §0, §4, §11
- escolha: o fork LMPrado-DZ23/open-lovable e o repositorio de desenvolvimento; branch dedicada,
  nunca main; sem force-push; PR para integrar. O repo git local em argon/ guarda o planejamento
  e o estado do goal. Push e PR seguem dependendo de aprovacao (publicacao externa).
- pendente: conciliar com o Plano Master V3.2, que previa monorepo Electron do zero (ver handoff).

## D-17 — Autorizacao explicita da F0 concedida; ON_HOLD -> IN_PROGRESS
- data: 2026-12-10T11:48:16-03:00
- autor: proprietario (Leandro Prado); registrado por claude (orquestrador)
- origem: chat Claude Code — "Sim, autorizo a F0", em resposta a pergunta que nomeava o ARGON, a F0 e o teto de R$ 0
- P0.1: OK (alvo, escopo, data, autor e origem registrados em GOAL_STATE.authorization)
- P0.2..P0.5, P0.7: OK (D-12); P0.6: OK (docs/goal/REVALIDACAO.md)
- limites: MAX_NEW_SPEND_BRL=0; sem assinatura nova, sem API paga de fallback, sem infra paga
- status: aprovada (supera D-10 e D-15)

## D-18 — Alcance da autorizacao
- data: 2026-12-10T11:48:16-03:00
- questao: a mensagem autoriza "a F0"; D-08 previa execucao continua F0..F12.
- escolha: executar a F0 inteira ate G1 sem pedir aprovacao por item. Ao fechar G1, informar o
  proprietario e seguir para F1 conforme D-08, salvo instrucao em contrario dada ate la.
- reversivel: sim

## D-19 — Orquestracao (instrucao do proprietario)
- data: 2026-12-10T11:48:16-03:00
- escolha: ~4+ agentes escrevendo, ajustado ao tempo real das suites e a fila de entrada no main;
  modelo do executor decidido pelo orquestrador conforme o peso da tarefa; revisores independentes
  Codex e DeepSeek.

## D-20 — Direcao definitiva: o fork existente e o repositorio oficial (supera D-13 e D-16)
- data: 2026-12-10
- origem: "Correcao definitiva de direcao" colada pelo proprietario no chat
- escolha: NAO criar repositorio novo. Desenvolvimento em github.com/LMPrado-DZ23/open-lovable
  (local: ../open-lovable-fork). Open Lovable e a base de codigo; ARGON e o produto e a arquitetura
  de destino. Nao recomecar do zero sem necessidade tecnica demonstrada. Componente inseguro nao e
  preservado por compatibilidade. Nenhuma execucao arbitraria por rota HTTP nem por comando do modelo.
- consequencia 1: a recomendacao (C) da auditoria 04 esta REJEITADA pelo proprietario.
- consequencia 2: o fork e publico -> planejamento, auditoria do Nexus, evidencias e estado do goal
  ficam so no git local de argon/ (regra 11). argon-recon/ nunca sai da maquina.
- consequencia 3: codigo do produto, spikes e testes vao para o fork, em branch dedicada, com PR.

## D-21 — Achado: a base real do fork nao e a main
- data: 2026-12-10
- evidencia: `gh pr list` e `git merge-base --is-ancestor` — 14 PRs empilhados (13 abertos, #9
  mesclado na pilha), ponta em origin/feat/connectors (154 commits a frente da main, 822 arquivos,
  autoria do proprietario/agentes, set/2026). A main (69bd93b) e praticamente o upstream.
  1 commit exclusivo em wip/p10-p11-approved-execution-20260924 fora da pilha.
- impacto: a auditoria 04 e as revisoes de Codex/DeepSeek examinaram a MAIN. Os 28 problemas e o
  mapa de 38 componentes precisam ser reconferidos contra a ponta antes do plano de integracao.
- escolha: auditoria delta da ponta + baseline real da suite antes de qualquer alteracao.
  Qual commit vira a base da branch do ARGON e decisao do proprietario (pilha de PRs dele).

## D-22 — Repositorio renomeado para LMPrado-DZ23/argon
- data: 2026-12-10
- origem: mensagem do proprietario no chat
- feito: remote `origin` do clone local atualizado; conferido com `gh repo view` e `git ls-remote`.
- nota: continua fork publico de firecrawl/open-lovable; D-20 (nada interno no repo publico) segue valendo.
- nota: a pasta local continua `open-lovable-fork` (ha agentes trabalhando nela e um worktree ligado); renomear depois.

## D-23 — Base da branch do ARGON: ponta da pilha (e50c9b3)
- data: 2026-12-10
- autor: proprietario ("Sim, usar a ponta"), sobre recomendacao da auditoria delta (handoff/05 §6)
- escolha: branch `argon/f0` criada em e50c9b38 (feat/connectors). Alternativas rejeitadas: main (69bd93b), 7a5155d.
- consequencias: os PRs #10..#14 e os 108 commits da branch manus entram sem auditoria previa -> o que nao e
  do MV-1 (conectores, SQL Supabase, publicacao, GitHub push) vai para QUARENTENA ate ser refeito atras do broker.
  Primeiro commit de produto: remover as rotas de execucao (run-command*, tag <command> em apply-ai-code*).
- os PRs abertos #1..#14 do proprietario NAO sao fechados nem mesclados por este goal.

## D-24 — Plano, goal, ADRs e estado publicados no repositorio do produto (supera parte de D-20)
- data: 2026-12-10
- origem: proprietario no chat — subir plano, goal e tudo o que for preciso para qualquer agente
  construir a partir de github.com/LMPrado-DZ23/argon, e atualizar o README com as instrucoes.
- escolha: pasta `argon/` no repositorio do produto vira a FONTE DE VERDADE (plano V3.2, goal V3.2,
  gates, matrizes, ameacas, ADRs, handoff, docs/goal/*). Publica-se por lista de permissao
  (script interno tools/publicar.py), com varredura de segredos antes do commit.
- NAO publicado (regra 11 de D-20 continua): ARGON_NEXUS_*, raw/, capturas e referencia visual do
  produto de referencia, PLANO-ARGON.md (v1), versoes historicas V2/V3.0/V3.1, painel, backups,
  inventario com hashes, argon-recon/.
- branch: `argon/dev` (integracao e padrao do repositorio); fases em `argon/f0-<item>`.
- reversivel: parcialmente (historico publico nao se apaga com garantia).

## D-25 — `argon/dev` publicada e definida como branch padrao do repositorio
- data: 2026-12-10
- feito: commit 83589c4 (README, AGENTS.md, argon/) enviado; `gh repo edit --default-branch argon/dev`.
- motivo: o README da pagina inicial e o clone padrao precisam mostrar o ARGON; a `main` fica intocada
  (os PRs #1..#14 do proprietario tem a `main` como base da pilha).
- reverter: `gh repo edit LMPrado-DZ23/argon --default-branch main`.

## D-26 — Continuidade atual limitada a F0/G1 e publicação condicionada a CI verde
- data: 2026-12-13
- autor: proprietario (Leandro Prado)
- origem: instrucao de continuidade do goal no chat
- escolha: a autorização operacional vigente cobre somente F0 até fechar G1; F1 e fases
  posteriores exigem autorização adicional explícita. Push/merge não é permitido sem essa
  autorização adicional e só pode ocorrer depois de CI remoto verde. Enquanto o CI não estiver
  verde, o trabalho permanece local, em branches de fase, sem publicação.
- status: aprovada
- reversivel: sim (nova instrução explícita do proprietário)
