# ARGON — CHANGELOG V3.1 → V3.2

Consolidação final do planejamento. Nada foi removido: 64 paridade, 32 superioridade,
30 alvos, 360 verificações, 20 frameworks, 26 capacidades Supabase e os 6 gates continuam
no escopo. Versões anteriores preservadas para rastreabilidade.

---

## 1. O que esta versão corrige

| # | Origem | Problema | Correção |
|---|---|---|---|
| C1 | Revisão ChatGPT/Qwen | documentos podiam ser lidos como autorização | todo documento declara que **não** autoriza; a única fonte é `authorization.granted` no estado |
| C2 | Revisão | START_GOAL tinha frase "a autorização foi dada pelo proprietário" | removida; o texto para colar deixou de afirmar autorização |
| C3 | Revisão | pré-condições espalhadas | **PARTE 0 bloqueante**: autorização, integridade, versão, ambiente, repo, branch, HEAD, ferramentas, revalidação |
| C4 | Revisão | risco de gasto silencioso | limites `MAX_NEW_SPEND_BRL=0`, `ALLOW_NEW_SUBSCRIPTIONS=false`, `ALLOW_PAID_API_FALLBACK=false`, `ALLOW_UNAPPROVED_INFRA_COST=false` |
| C5 | Revisão | revalidação sem limite virava loop | teto de 8 h de trabalho ativo; item classificado VERIFIED/CHANGED/NOT_VERIFIED/BLOCKED |
| C6 | Revisão | escopo mudava sem registro | baseline por fase em `SCOPE_BASELINE.json`; > 20% exige revisão formal |
| C7 | Revisão | autoria e aprovação se confundiam | `ARGON_ORCHESTRATION_POLICY.md`: autor não é único aprovador; revisão cruzada entre provedores |
| C8 | Revisão | checkpoints sem disciplina | registro obrigatório (repo, branch, HEAD, worktree, agente, testes, commit, rollback); proibido force-push |
| C9 | Revisão | credenciais tratadas por alto | arquitetura completa: cofre, SO, criptografia, rotação, revogação, isolamento, redação, filhos, preview/MCP, auditoria, testes de vazamento |
| C10 | Revisão | G6 versus "seis gates fechados" | `G1..G5` = conclusão técnica; `G6` = superioridade competitiva, pode ficar `NOT_VERIFIED` sem bloquear |
| C11 | Revisão | caminho crítico não vinha do grafo | recalculado: `F0→F1→F2→F3→F4→F5→F11→F12` = **157–211 dd** |
| C12 | Revisão | somas divergentes | 271–363 dd conferido nas 13 fases |
| C13 | Revisão | spike de benchmark ausente | `F0.7` explícito no Plano, no Goal e no painel; 7 spikes + 5 ADRs |
| C14 | Revisão | bootstrap apontava para F0.2 | agora `F0.1` (ADRs) antes de qualquer spike |
| C15 | Revisão | gate inicial já era PLAN_READY | `gate: null`, `gate_state: PENDING`, `state: ON_HOLD` |
| C16 | Revisão | D01/D02 sem definição local | mapa D↔B em `ARGON_EXTERNAL_DEPENDENCIES.md` §0 |
| C17 | Revisão | diferenças START/PLANO/GOAL | PARTE 0..10 do START alinhada ao Plano §2.6 e ao Goal §3/§4 |
| C18 | Revisão | referências a versões antigas | Goal V3.2 depende do Plano V3.2; V3.0/V3.1 só para rastreabilidade |
| C19 | Painel | faltavam blocos de gestão | +4 seções: tarefas por status, agentes, commits/checkpoints, testes |
| C20 | Painel | evidência era texto solto | link local para o arquivo de evidência |
| C21 | Painel | dado ausente quebrava o gerador | matriz ausente vira seção vazia com aviso; nunca inventa número |
| C22 | Painel | autorização não aparecia | selo "Autorização: NÃO CONCEDIDA" no cabeçalho |

## 2. Arquivos novos

`ARGON_PLANO_MASTER_V3.2_FINAL.txt` · `ARGON_GOAL_MASTER_V3.2_FINAL.txt` ·
`ARGON_ORCHESTRATION_POLICY.md` · `ARGON_PAINEL_SPECIFICATION.md` ·
`ARGON_VALIDACAO_DOCUMENTAL_FINAL.md` · `ARGON_VALIDACAO_PAINEL.md` ·
`ARGON_CHANGELOG_V3.1_V3.2.md` · `ARGON_BACKUP_PLANEJAMENTO_V3.2.zip` (+ SHA-256) ·
`painel/validar-tudo.py` · `painel/verificar-integridade.py` · `painel/restaurar-backup.py`.

## 3. Números (inalterados)

```
Paridade 64 · Superioridade 32 · Alvos 30 · Verificações 360 · Frameworks 20
Supabase 26 (+3 auxiliares) · Gates 6 · Fases F0..F12 · Tarefas 86 · Requisitos 96
Esforço 271–363 dd · Caminho crítico 157–211 dd
```

## 4. O que continua igual de propósito

- Escopo completo (nenhum MVP).
- Interface: chat ~30% / preview ~70%.
- Isolamento em 8 camadas e fail-closed.
- 30 alvos com 12 testes cada.
- 20 frameworks com critério de aceite.
- 26 capacidades Supabase obrigatórias.
- Auditoria estática do Nexus preservada; dinâmica segue bloqueada (B-01/B-02).
- Estado: **PLANNING_COMPLETE — ON_HOLD**, implementação 0%.
