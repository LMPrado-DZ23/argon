# F0.2 — revisão independente do HMR

Data: 2026-12-13  
Revisor: McClintock (agente independente)  
Commits revisados: `7b73585`, `469a21e`

## Veredito

`PARTIAL` para F0.2; `PASS` para M3 no harness sintético.

## Evidência confirmada

- A fixture é inicializada em V1 antes do Vite e restaurada em `finally`.
- A escrita temporária seguida de `rename` produz V1→V2 via HMR.
- O smoke foi executado duas vezes consecutivas com `EXIT 0`.
- Nas duas execuções: `updatePaintCount=3`, `captureChanged=true` e `fixture-restored`.
- O teste agora falha se não observar `updatePaintCount > 0`.

## Limites que permanecem

O resultado não fecha o contrato completo do produto: ainda faltam preview real, WebContentsView/CDP, broker, permission boundary do Electron, M4 diagnóstico e M5 árvore completa de subprocessos/crash. Portanto F0.2 e G1 permanecem `PARTIAL/BLOCKED`.

EVIDENCE: `.\node_modules\\.bin\\electron.cmd --no-sandbox hmr-smoke.mjs` duas vezes -> ambos `EXIT 0`, `updatePaintCount=3`, `captureChanged=true` (commits `7b73585`, `469a21e`).
