# F0.2 — revisão independente final de árvore de processos M5

Data: 2026-12-13  
Revisor: Aristotle (agente independente)  
Commit revisado: `c4e48a6`

## Veredito

`PASS` para a matriz local Windows de fechamento gracioso + crash induzido; `PARTIAL` para o escopo geral de M5.

## Evidência confirmada

- O modo crash usa `process.crash()` após handshake do utility.
- O smoke exige o código Windows exato `4294930435` e `signal=null`; falhas arbitrárias não passam.
- Duas execuções cobriram quatro cenários: graceful×2 e crash×2.
- Todos terminaram sem `childPid` vivo nem descendentes, após polling de 2 segundos.

## Limites restantes

O código é específico do Windows; não cobre falha antes do fork/handshake, operação funcional do utility ou processos completamente desanexados. A prova não deve ser generalizada para outros sistemas.

EVIDENCE: `npm run m5:smoke` duas vezes -> quatro cenários PASS, `code=0` gracioso e `code=4294930435` no crash (commit `c4e48a6`).
