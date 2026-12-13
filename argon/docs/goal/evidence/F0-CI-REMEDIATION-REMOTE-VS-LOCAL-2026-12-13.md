# ARGON — remediação dos três PRs com CI falho

Data: 2026-12-13  
Escopo: diagnóstico somente leitura e validação local; nenhuma publicação.

## Falhas remotas observadas

| PR | ref remoto observado | falha determinística |
|---|---|---|
| #15 | `b138491c4669a1dbd00d5d102e0952d031a7ad2b` | `npm run security:audit`: 27 vulnerabilidades (17 moderate, 8 high, 2 critical) |
| #16 | `b440dba78fba6a9c4db203aa47f7caab5bce709c` | `argon/spikes/f0-02-electron/preload.cjs:1:40`: `@typescript-eslint/no-require-imports` |
| #17 | `a0696332962fdca427accbb6990ca0941102b3eb` | mesma falha de lint herdada pelo spike F0.2 |

EVIDENCE: `gh pr view 15/16/17 --repo LMPrado-DZ23/argon --json statusCheckRollup` e `gh run view ... --log-failed` -> os três checks `verify` falharam; portability, postgres e auth passaram.

EVIDENCE: `argon/docs/goal/evidence/F0-08-AUDIT-CURRENT-2026-12-13.json` -> snapshot JSON do audit no closure antigo, preservando a lista que reprova o estado remoto anterior.

## Remediação local verificada

- F0.2 local: `argon/f0-02-electron@1e29c0d` (correção de dependências vulneráveis e lint, mais log do check).
- F0.2: `npm run lint` -> `EXIT 0`.
- F0.2: `npm run security:audit` -> `found 0 vulnerabilities`, `EXIT 0`.
- F0.2: `npm run check` -> `EXIT 0`; admission, lint, typecheck, 283 testes principais, 131 roadmap, 8 MJS, Next.js 15.5.29 e worker PASS. Saída integral em `argon/docs/goal/evidence/F0-02-CI-REMEDIATION-CHECK-2026-12-13.log` no branch F0.2.
- F0.4 local: `argon/f0-04-sqlite@1455239`; `npm run lint` -> `EXIT 0`; `npm audit --audit-level=low` -> `found 0 vulnerabilities`, `EXIT 0`.

## Estado de publicação

Esta evidência não certifica CI remoto. Os refs remotos #15–#17 continuam nos hashes antigos; os commits locais corrigidos não foram enviados. Não promover G1, não fechar/mesclar PRs e não fazer push sem autorização adicional e CI remoto verde.

Resultado: `LOCAL_REMEDIATION_VERIFIED / REMOTE_CI_NOT_TESTED`.
