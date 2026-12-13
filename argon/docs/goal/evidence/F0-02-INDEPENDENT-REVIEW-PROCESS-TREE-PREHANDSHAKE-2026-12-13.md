# F0.2 — revisão independente M5 pré-handshake

Revisor: Aristotle (independente, somente leitura)
Código runtime revisado: `6d6e483`; provenance/documentação atual: `b595dff`.

## Veredito

`PASS` para a matriz local Windows dos três cenários; `PARTIAL` para F0.2.

## Confirmado

- graceful, falha após fork antes de `utility-ready` e crash induzido são executados separadamente;
- códigos esperados `0`, `23` e `4294930435` são exigidos;
- cada cenário valida PID e polling de cleanup de 2 segundos;
- duas execuções não deixam filho nem descendente.

## Limites

Windows-specific; falhas induzidas; não prova falha espontânea de fork, IPC funcional completo, processos desanexados, provider/sandbox real ou integração WebContentsView/CDP.

EVIDENCE: `npm run m5:smoke` duas vezes -> matriz local PASS, F0.2 geral PARTIAL.
