# BLOCKERS — ARGON

Um bloqueio nunca conta como PASS. Registrar e seguir o que e independente.

## B-01 — Sem VM Windows isolada para auditoria dinamica
- tipo: AMBIENTE
- desde: 2026-12-09
- impede: G6 (comparacao medida com o Nexus)
- alternativa em uso: auditoria estatica; metas absolutas do produto
- o que segue rodando: todo o desenvolvimento
- retry: quando houver Hyper-V, maquina dedicada ou nuvem com snapshot

## B-02 — Sem licenca do Nexus
- tipo: LICENCA
- desde: 2026-12-09
- impede: observar fluxo de licenca/quota/admin do original
- alternativa em uso: nenhuma; nao se contorna licenciamento
- retry: apenas com licenca legitima

## B-03 — Sem certificado de assinatura de codigo
- tipo: CREDENCIAL
- desde: 2026-12-09
- impede: G4 sem ressalva
- alternativa em uso: adiar e declarar o risco
- retry: decisao DCE-02

## B-04 — Licenca dos 4 CLIs delegados nao confirmada
- tipo: LICENCA
- desde: 2026-12-09
- impede: distribuir integracao por CLI
- alternativa em uso: integracao por API
- retry: verificacao em F0.8
