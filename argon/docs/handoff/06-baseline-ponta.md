# 06 - Baseline da ponta da pilha (feat/connectors e50c9b3)

Data: 2026-12-10. Worktree `D:\IA-Workspace\Claude Desktop\projects\open-lovable\open-lovable-tip` (HEAD destacado em e50c9b3).
Ambiente: Windows 11 x64, Node v26.13.0, npm 11.20.0, Docker 29.10.1, 32 CPUs logicas. Nada alterado no codigo.
Evidencia estruturada: `docs/goal/evidence/BASELINE-PONTA-e50c9b3.json` (status PARTIAL).

## Resultado por comando

| Comando | Exit | Duracao | Passou / falhou / pulou |
|---|---|---|---|
| `npm ci` | 0 | 46 s | 645 pacotes; 20 vulnerabilidades reportadas |
| `npm run check:admission` | 0 | 1,9 s | passed=true, 14 candidatos |
| `npm run lint` | 0 | 14,4 s | 0 erros, 0 avisos |
| `npm run typecheck` | 0 | 25,1 s | sem erros |
| `npm run build:worker` | 0 | 1,1 s | worker 235,1 kB |
| `npm test` | 0 | 195,5 s | 414 / 0 / 0 (275 + roadmap TS 131 + roadmap MJS 8) |
| `npm run test:api` | 0 | 6,4 s | 12 / 0 / 0 |
| `npm run test:code` | 0 | 2,4 s | 12 / 0 / 0 |
| `npm run test:integration` | 0 | 5,3 s | 1 / 0 / 0 |
| `npm run test:roadmap` | 0 | 16,9 s | 139 / 0 / 0 (131 TS + 8 MJS) |
| `npm run build` | 0 | 97,0 s | Next 15.5.26 compilou; worker reconstruido |
| `npm run security:audit` | 1 | 10,6 s | 27 vulnerabilidades (17 moderate, 8 high, 2 critical) |
| `npx playwright install chromium` | 0 | 47,3 s | baixou revisao 1243 (114,6 MiB) fora do repo |
| `npm run test:e2e` (exec. 1) | 1 | 140,8 s | 34 / 1 / 0 |
| `npm run test:e2e` (exec. 2) | 1 | 146,4 s | 34 / 1 / 0 (mesma falha) |
| `visual-workflow.spec.ts` isolado (2x) | 0 | 39 s cada | 3 / 0 / 0 nas duas |
| `npm run test:postgres` (Docker 17-alpine descartavel) 1a | 0 | 7,3 s | 11 / 0 / 0 |
| `npm run test:postgres` 2a (repetibilidade) | 0 | 5,2 s | 11 / 0 / 0 |
| ciclo rapido (lint, typecheck, api, code, integration, roadmap) | 0 | 74,6 s | verde |
| `npm run check` (ciclo completo) | 0 | 299,6 s | verde |

Tempos para dimensionar paralelismo: ciclo completo ~5,0 min; ciclo rapido ~1,25 min; so o `npm test` ~3,3 min; build ~1,6 min; e2e ~2,4 min. As suites usam `--test-concurrency=1` e Playwright 1 worker. O e2e ocupa as portas 3100-3103, entao dois agentes nao podem rodar e2e ao mesmo tempo no mesmo host.

## Falhas preexistentes

| Suite | Teste | Erro | Classe |
|---|---|---|---|
| e2e `tests/e2e/visual-workflow.spec.ts:9` | visual references survive reload and feed a reviewed proposal on desktop | `getByRole('button',{name:'Aprovar revisão'})` nao ficou visivel em 5 s; a UI seguia em "Lendo o projeto e planejando…" | ambiente (dependente de ordem/carga) |

Reproducao: falhou 2 de 2 na suite completa; passou 2 de 2 isolada; a variante mobile e o teste "planning" passam na suite completa. Causa raiz nao investigada; defeito de codigo nao confirmado nem descartado. Para comparar no futuro: se este teste falhar de novo na suite completa e passar isolado, e preexistente.

Nao sao falhas, mas ficam registradas: 10 `uncaughtException ECONNRESET` do servidor em `/api/run-command-v2` durante `smoke.spec.ts` (testes passaram) e o aviso `localStorage` do Node 26. O `npm audit` tem 2 criticas (`next`: cache poisoning de SSG/ISR self-hosted; `cross-spawn`: injecao de comando no Windows, transitiva) e 8 altas (firecrawl-js, @vercel/sandbox, zod, zod-to-json-schema, sharp, undici, follow-redirects, source-map-js). O `npm ci` contou 20 e o `audit` 27 porque o banco de avisos mudou entre as duas chamadas.

## O que nao rodou e por que

- `npm run test:auth-server`: NOT_TESTED. Precisa da imagem GoTrue de `docs/admission/auth-ci-image.json`, que nao esta no disco, e do segredo JWT do CI. Puxar imagem de terceiros nao foi autorizado.
- Postgres usou `postgres:17-alpine` local; o CI usa 18-alpine por digest (nao puxado). Postgres 18 fica NOT_TESTED.
- CI real (Linux, Node 22) e jobs de portabilidade macOS/Windows: NOT_TESTED. Aqui so Windows + Node 26.
- Providers reais (Firecrawl, E2B, Vercel Sandbox, OpenAI/Anthropic/Gemini/Groq, Supabase, GitHub): BLOCKED, sem credencial. O e2e usa o gateway fixture local.
- `npm run dev`, `verify:baseline`, `recovery`, `postgres:admin`: nao exercitados.
- Postinstall de `esbuild` e `unrs-resolver`: o npm avisou que nao estao cobertos por allowScripts; nao verifiquei se rodaram (o esbuild funcionou no build).

## Estado final

`git status --short`: vazio (package-lock.json e demais versionados intactos). Ignorados criados: `.next/`, `.open-lovable-build/`, `next-env.d.ts`, `node_modules/`, `playwright-report/`, `test-results/`, `tsconfig.tsbuildinfo`.

Processos: servidores do Playwright encerrados pelo proprio runner (portas 3100-3103 sem LISTENING). O container `ol-baseline-pg-*` que subi foi parado e removido (a primeira tentativa de bind na porta 55432 falhou porque ela era de outro container; removi so o meu e usei porta efemera). Containers de terceiros (`mdfe-ev-pg`, `mdfe-ev-redis` etc.) nao foram tocados. Nenhum `.env` criado, nenhuma credencial usada.
