# Revisão independente — F0.2 HMR, sandbox e limpeza

Data: 2026-12-13  
Código revisado: `argon/f0-02-electron@87fd0f2`  
Documentação: `argon/f0-02-electron@9a3cca6`  
Revisor: agente independente Aristotle  
Modo: somente leitura

## Veredito

**PARTIAL — não promove F0.2 para PASS.**

## Confirmado

- Worktree limpo; `git diff --check` PASS.
- JSONs e checkpoints parseáveis.
- HMR sem `--no-sandbox`: render inicial, HMR V1→V2, pintura, captura não vazia, pixels alterados e `atomicWrite=true`.
- M5 sem `--no-sandbox`: graceful, pre-handshake-failure e crash com `childAliveAfterClose=false` e `descendantsAfterClose=[]`.
- `atomicWrite` remove o temporário após exaustão dos retries.
- Limpeza restrita de `main.js.<pid>.tmp` no início e no `finally`; evidência `TEMP_COUNT=0`.
- Estados e checkpoints mantêm honestamente o status `PARTIAL`.

## Limites que permanecem

1. O caminho de retry foi exercitado com `EPERM` determinístico na fixture; falha real de `rename` por lock/antivírus/Windows e o código `EBUSY` ainda não foram forçados.
2. A limpeza cobre apenas o padrão temporário do fixture, não qualquer artefato de processo interrompido.
3. F0.2 ainda não prova WebContentsView/CDP/broker do produto, provider/sandbox real, diagnóstico M4, crash do main, árvore completa, portabilidade ou integração real do preview.

## Follow-up técnico

- O fixture agora permite injetar falhas `EPERM` antes do `rename`, sem alterar o produto.
- Execução normal passou com `renameRetryCount=0`; execução com três falhas injetadas passou com `renameRetryCount=3`, HMR V1→V2, captura alterada e limpeza do fixture.
- Evidência: `argon/docs/goal/evidence/F0-02-HMR-RETRY-2026-12-13.log`.

O retry foi provado no fixture; as limitações de integração do preview real e portabilidade permanecem. O veredito continua `PARTIAL`.

O follow-up também não prova exaustão dos 40 attempts nem a limpeza após uma falha definitiva; esses cenários permanecem `NOT_TESTED`.

EVIDENCE: revisão independente somente leitura -> `PARTIAL`; não autoriza push, merge ou fechamento do G1.
