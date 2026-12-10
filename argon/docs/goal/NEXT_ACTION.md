# PROXIMA ACAO

item: F0.1 (conciliacao)
titulo: Conciliar e aceitar os 5 ADRs
comando: devolver aos autores os bloqueadores de docs/adr/REVISAO-CODEX-ADRS.md e REVISAO-DEEPSEEK-ADRS.md,
         alinhando cada decisao a base real (fork e50c9b3: Next.js + worker duravel + node:sqlite)
criterio: 0 bloqueador aberto nas duas revisoes; ADRs com Status ACEITO; evidencia em evidence/F0-01.json
pre-condicao: authorization.granted = true (D-17) — OK
depois: F0.2..F0.7 em paralelo, um worktree por agente a partir de argon/dev, branches argon/f0-<item>
leitura obrigatoria: AGENTS.md (raiz) e argon/docs/handoff/HANDOFF.md
