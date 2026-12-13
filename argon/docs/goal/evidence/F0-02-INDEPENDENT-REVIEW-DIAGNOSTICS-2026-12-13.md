# F0.2 — revisão independente de diagnóstico M4

Data: 2026-12-13  
Revisor: Aristotle (agente independente)  
Commits revisados: `b1615b3`, `9b6ae7f`

## Veredito

`PARTIAL` para M4; `PASS` para o contrato unitariamente testado.

## Evidência confirmada

- Estados `responding`, `errors` e `unavailable` cobertos.
- Payload JSON inválido, stdout acima de 65.536 bytes, falha do probe e 22 registros rejeitados.
- Rejeição de `provider.runCommand()` agora retorna `unavailable`, sem exceção escapar.
- Teste direcionado: 5 testes, 5 PASS.
- `npm run check`: EXIT 0; 279 testes da suíte principal, 131 roadmap, 8 MJS e build passaram no HEAD anterior à última correção; a correção foi validada no teste direcionado.

## Limites restantes

O `probeScript` real ainda não foi executado em um sandbox: leitura de `/tmp/vite.log`, regex Vite, fetch real em `127.0.0.1:5173`, redirect/timeout/cancelamento e `isRendering` continuam fora da prova. M4 permanece parcial e F0.2/G1 não podem ser promovidos a concluídos.

EVIDENCE: `npx tsx --import ./tests/setup.mjs --test tests/sandbox-diagnostics.test.ts` -> 5/5 PASS no commit `9b6ae7f`.
