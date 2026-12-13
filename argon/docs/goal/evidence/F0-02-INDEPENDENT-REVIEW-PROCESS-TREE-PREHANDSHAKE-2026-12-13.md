# F0.2 — revisão independente M5 pré-handshake

Data: 2026-12-13  
Revisor: Aristotle (agente independente)  
Commit revisado: `6d6e483`

## Veredito

`PASS` para a matriz local Windows dos três cenários; `PARTIAL` para o escopo geral.

## Evidência confirmada

- Graceful, falha após `fork()` antes de `utility-ready` e crash induzido são executados separadamente.
- Os códigos esperados são exigidos exatamente: `0`, `23` e `4294930435`.
- Cada cenário tem PID filho válido e polling de cleanup de 2 segundos.
- Duas execuções completas não deixaram filho nem descendente.

## Limites restantes

O teste é Windows-specific, usa falhas induzidas, não prova erro espontâneo de fork, IPC funcional ou processos desanexados. O M5 geral permanece parcial fora da matriz reproduzida.

EVIDENCE: `npm run m5:smoke` duas vezes -> graceful/pre-handshake/crash PASS em cada execução (commit `6d6e483`).
