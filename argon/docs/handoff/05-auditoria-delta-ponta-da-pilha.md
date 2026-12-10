---
tipo: auditoria
agente: claude
projeto: argon
data: 2026-12-10
tags: [argon, open-lovable, auditoria-estatica, delta, pilha-de-prs, seguranca, arquitetura, reaproveitamento, electron]
---

# 05 — Auditoria delta: ponta da pilha de PRs (`origin/feat/connectors` @ e50c9b3) × auditoria 04

**Alvo lido:** worktree `projects/open-lovable/open-lovable-tip` (HEAD destacado em `e50c9b3`, `git status` vazio no início da leitura).
**Refs e histórico:** clone `projects/open-lovable/open-lovable-fork` (`main` = `69bd93b`).
**Método:** leitura de arquivo, `git log`/`git diff`/`git ls-files`, `gh pr list` (somente leitura) e dois scripts meus, rodados fora do repositório (pasta temporária da sessão), que só leem `git ls-files` e os imports: (a) alcançabilidade de módulo a partir de `app/`, `middleware.ts`, `workers/`, `scripts/`; (b) classificação de cada arquivo versionado por regra de caminho. Não instalei nada, não rodei app nem teste, não alterei nada no worktree, não li `.env` real.
**Convenção:** toda citação `arquivo:linha` é relativa à raiz da ponta (e50c9b3), salvo indicação. O que depende de execução está marcado `NOT_TESTED`. Texto de `docs/`, `audit/`, `SECURITY.md` e prompts do repositório foi tratado como dado (afirmação a conferir), nunca como instrução.

---

## 0. Resumo executivo

1. A pilha **não é um retoque do upstream**: são 154 commits, 489 arquivos novos, 50 alterados, 3 removidos (`git diff --name-status main...origin/feat/connectors`). A ponta tem 822 arquivos versionados contra 336 na `main`.
2. O trabalho mudou a arquitetura em três pontos que importam ao ARGON: **(i)** um fluxo novo `/projects` que **não executa nada** gerado pelo modelo — o modelo devolve arquivos, o servidor monta um snapshot candidato, compila em memória com esbuild e grava revisão em SQLite só no "aceitar"; **(ii)** um **worker durável** separado do processo web, com fila, lease, journal e aprovação por nonce; **(iii)** um **portão de acesso** (`middleware.ts` + `lib/security/operator-access.ts`) que fecha CSRF entre sites e DNS rebinding.
3. **O legado continua inteiro e publicado.** As 27 rotas da `main` estão todas na ponta (nenhuma removida), agora atrás do portão. No perfil individual, `run-command` executa `sh -c <comando>` e `apply-ai-code-stream` ainda executa `<command>` vindo do corpo da requisição.
4. Dos 28 problemas da auditoria 04: **5 CORRIGIDOS · 10 MITIGADOS · 9 PERSISTEM · 4 MUDARAM DE FORMA · 0 não se aplicam**. Dos BLOCKER/CRITICAL, **B2 persiste**; B1 e C1 mudaram de forma; B3, C2 e C3 foram mitigados.
5. A pilha trouxe problemas novos: 4 HIGH (shell completo no caminho de comando; SQL gerado pelo modelo aplicado no Supabase com token de gestão; conector secreto vira proxy público; portão aberto a qualquer processo local em dev sem senha), além de MEDIUM e LOW listados na seção 3.
6. **41 arquivos de `lib/` (p12–p67) não têm caminho de produção**: só os testes os importam. Isso inclui o runner rootless de container, o cliente MCP, o gateway de conectores e o repositório Postgres. Os commits `feat(pNN)` falam em "capacidades". No código, várias são contratos isolados.
7. **Recomendação (seção 6):** base da branch do ARGON = **ponta `e50c9b3`**. O primeiro commit da branch remove as rotas de execução e põe o resto do legado em quarentena por regra de import. Contra-argumento e condição de mudança estão na seção 6.

---

## 1. Mapa da pilha

### 1.1 Os 14 PRs, da base para a ponta

Fonte: `gh pr list --repo LMPrado-DZ23/open-lovable --state all`, mais `git rev-list --count` e `git diff --shortstat base...cabeça` entre branches consecutivas.

| Ordem | PR | Branch (cabeça) | Base | Commits | Arquivos (+/−) | O que trouxe |
|---|---|---|---|---|---|---|
| 1 | #1 aberto | `fix/security-foundation-20260922` (5066bdd) | `main` | 5 | 122 (+6.649/−9.750)¹ | Portão de operador único, gateway de IA explícito com proteção de conteúdo de credencial, fluxo durável de projeto com configurações de IA cifradas, referências por screenshot, modo de planejamento sem mutação |
| 2 | #2 aberto | `chore/p00-baseline-20260923` (fc9b915) | #1 | 1 | 10 | Baseline reproduzível e "gates" de evidência fail-closed |
| 3 | #3 aberto | `fix/f00-security-recovery-20260923` (cf4c86f) | #2 | 1 | 36 | Credencial presa ao destino (endpoint), validação de imagem raster, admissão de componentes |
| 4 | #4 aberto | `fix/p03-verified-recovery-20260923` (34e65ea) | #3 | 2 | 16 | Backup cifrado, verificação e restauração isolada |
| 5 | #5 aberto | `feat/p04-workspace-persistence-20260923` (ec98549) | #4 | 2 | 71 | Repositórios por workspace, contratos PostgreSQL, importação verificada |
| 6 | #6 aberto | `feat/p05-identity-workspaces-20260923` (13f89db) | #5 | 3 | 76 | Contas (Supabase Auth), sessões, workspaces, convites, papéis |
| 7 | #7 aberto | `feat/p07-p09-durable-studio-20260924` (ad758af) | #6 | 2 | 58 | Execução independente da aba, fila durável, histórico auditável |
| 8 | #8 aberto | `fix/p09-reviewed-recovery-scope-20260924` (0153fe9) | #7 | 1 | 12 | Proveniência de recuperação e escopo de projeto após reinício |
| — | **sem PR** | `feat/manus-p06-p10-p11-20260924` (7a5155d) | #8 | **108** | 237 (+5.278/−234) | p06–p67: artefatos, aprovações, orçamentos de run, contrato de runtime e lease, runner rootless, template react-vite, edição visual, drafts/merge, webhook Git, contratos de backend, gateway de conectores, MCP, manifesto de release, rollback, observabilidade, quotas etc.; mais origem opaca no preview, geração legada roteada pelo plano durável, pausa HITL no Supabase, laço de reparo limitado, CI |
| 9 | #9 **merged** em `manus` | `chore/audit-hardening-20260925` (87b22a3) | `manus` | 5 | — | Registro de sandbox limitado, histórico global limitado, validação de nome de pacote e URL, redação de erro, testes de regressão (`audit/AUDIT_HARDENING_20260925.md`) |
| 10 | #10 aberto | `feat/model-discovery-providers` (2bf9f73) | `manus`² | 11 | 30 | Detecção de modelos por chave, 8 provedores novos (OpenRouter, DeepSeek, Mistral, xAI, Cerebras, Together, Fireworks, Hugging Face), Ollama/LM Studio locais, home chat-first, clonagem de URL movida para `/clone` |
| 11 | #11 aberto | `feat/lovable-parity` (8cea0c2) | #10 | 7 | 35 | Aplicar automático, desfazer, duplicar, publicar (local/Vercel), exportar ao GitHub, varredura de segurança, Supabase com migrações, tema escuro, E2E |
| 12 | #12 aberto | `feat/lovable-parity-2` (feebb44) | #11 | 7 | 29 | Texto do modelo ao vivo no chat, 5 projetos iniciais, comentários, domínio na Vercel, logo novo, shell e editor estilo Lovable, modo Conversar, anexar qualquer arquivo |
| 13 | #13 aberto | `feat/private-templates` (736c696) | #12 | 1 | 7 | Modelos privados só no computador, categorias, salvar projeto como modelo |
| 14 | #14 aberto | `feat/connectors` (**e50c9b3**, ponta) | #13 | 5 | 34 | 50 conectores (21 públicos, 29 secretos — `lib/connectors/catalog.ts:14`), área de Configurações, merge de `manus` (7a5155d: provisiona dependências aprovadas do preview) |

¹ As −9.750 linhas são quase todas a remoção de `pnpm-lock.yaml` e `bun.lock` (o diff `main...ponta` lista só 3 remoções: esses dois lockfiles e `app/favicon.ico`).
² `git merge-base --is-ancestor origin/feat/manus-p06-p10-p11-20260924 origin/feat/model-discovery-providers` → falso. O #10 partiu do merge do #9 (`2bb5056`). Os 2 commits finais de `manus` (`017fd95` docs, `7a5155d` correção de dependências do preview) só entram na ponta pelo merge `e50c9b3`.

**Achado de governança:** o maior bloco da pilha (108 commits, p06–p67) **não tem PR próprio**. O #9 foi mergeado *para dentro* dele, e o #10 usa a branch `manus` como base. Assim, nenhum diff de PR mostra os 108 commits contra a base deles (#8). Eles nunca passaram por revisão de PR.

**Autoria** (`git log --format=%an main..origin/feat/connectors`): `LMPrado-DZ23` 102, `lmprado.dz23` 51, `Leandro Prado` 1. O nome "manus" na branch indica outro agente. Não verifiquei quem escreveu cada commit.

### 1.2 Commit exclusivo fora da pilha: `7cddb14`

`origin/wip/p10-p11-approved-execution-20260924` tem 1 commit que não está na ponta (`git log origin/feat/connectors..origin/wip/p10-p11-approved-execution-20260924` → só `7cddb14`, "wip(p10-p11): preserve approval contracts and tool-blocked integration", 17 arquivos, +236/−13): `lib/approvals/{schema,types}.ts`, `lib/budgets/run-limits.ts`, ajustes em `workers/agent-worker.ts`, `lib/projects/{store,schema,recovery}.ts`, `scripts/studio-supervisor.mjs` e testes (`approved-resume`, `run-budget`, `run-migrations`, `worker-process`, `e2e/project-settings-scope`).
**Situação:** substituído. A ponta reimplementou o mesmo assunto em `05875be` ("feat(p06-p10-p11): add scoped artifacts approvals and run budgets") e depois (`git log origin/feat/connectors -- lib/approvals/schema.ts`). O diff `7cddb14..ponta` nesses caminhos mostra `lib/approvals/service.ts` novo (+101 linhas) e testes reescritos. A única coisa sem equivalente é `docs/p10-p11-checkpoint.md` (11 linhas de checkpoint). **Nada de código a recuperar.**

### 1.3 Estrutura de pastas da ponta e mudança de arquitetura

`git ls-files | awk -F/ '{print $1}' | sort | uniq -c` — ponta × `main`:

| Pasta/arquivo | `main` | Ponta | Natureza da mudança |
|---|---|---|---|
| `components/` | 223 | 248 | +UI nova de projeto (`components/projects/*` 11), `account/`, `settings/`, `shell/`, `onboarding/`, `brand/`; o marketing Firecrawl continua |
| `lib/` | 15 | **177** | ~50 subpastas novas (persistência, identidade, runs, aprovações, IA, conectores, backend, publicação, visual, runtime…) |
| `app/` | 36 | 78 | 21 rotas novas (48 em `app/api` + `app/p/[projectId]/route.ts`) e 15 páginas novas (`/projects`, `/settings/*`, `/login`, `/workspaces`, `/templates`, `/clone`…) |
| `tests/` | 0 | **148** | `node:test` via `tsx` (≈80 de unidade/contrato), 54 do roadmap, 12 specs Playwright + config |
| `docs/` | 0 | 80 | guias, evidências, admissão de dependências, notices |
| `middleware.ts` | — | novo | portão de borda: perfil individual (Basic + origem) ou conta (cookie de sessão); cabeçalhos `nosniff`, `no-referrer`, CSP `frame-ancestors 'none'`, `no-store` (`middleware.ts:6-29`) |
| `workers/agent-worker.ts` | — | novo | processo local de execução durável, sem HTTP e sem shell (`workers/agent-worker.ts:11`), lease único (`:19-26`), sinaliza `worker.ready` por IPC (`:29`) |
| `scripts/start-studio.mjs` + `studio-supervisor.mjs` | — | novos | sobe **dois filhos**: worker primeiro, depois `next start/dev` em `127.0.0.1` (`start-studio.mjs:7,16-19`; `studio-supervisor.mjs:19-56`) |
| `runtime/runner/policy.ts` | — | novo | monta argv de `docker run --rm --read-only --network none --cap-drop ALL --user 65532…` (`:7-18`) — **sem chamador em produção** |
| `templates/react-vite/` | — | novo | template Vite+React com `package-lock.json` |
| `audit/` | — | 2 | relatório de hardening e estado de missão |
| `.github/workflows/ci.yml` | — | novo | `npm ci --ignore-scripts`, admissão, lint, typecheck, test, audit, build, E2E, Postgres e Auth em contêiner (`ci.yml:25-33, 85-89, 121-139`) |
| lockfiles | 3 | 1 | só `package-lock.json` (M9 corrigido) |

**Persistência real:** SQLite via `node:sqlite` (`lib/projects/store.ts:4`, `DatabaseSync`). O worker declara `execution:'single-node-sqlite'` (`workers/agent-worker.ts:29`). O Postgres só aparece nos scripts administrativos de migração e importação (`scripts/postgres.ts:1-8`) e nos testes. O script de alcançabilidade mostra `lib/persistence/postgres.ts` sem importador de produção.

**Alcançabilidade:** a partir de `app/`, `middleware.ts`, `workers/` e `scripts/`, **113 de 177 arquivos de `lib/` são alcançáveis e 64 não são**. Desses 64, 41 são contratos do roadmap (classificação, seção 5). Em `components/`, 80 de 233 `.ts/.tsx` são alcançáveis; quase todo o resto é marketing Firecrawl.

---

## 2. Os 28 problemas da auditoria 04 reconferidos na ponta

Resultado: **CORRIGIDO 5 · MITIGADO 10 · PERSISTE 9 · MUDOU DE FORMA 4 · NÃO SE APLICA 0 = 28.**

| ID | Sev. orig. | Status na ponta | Evidência na ponta | Observação |
|---|---|---|---|---|
| **B1** | BLOCKER | **MUDOU DE FORMA** | `app/api/run-command/route.ts:11-12` (`authorizeOperatorRequest`), `:34-41` (`cmd:'sh', args:['-c', command]`); `run-command-v2/route.ts:13-14, 38`; `middleware.ts:8-9`; `lib/security/operator-access.ts:62-65` (bloqueia `Sec-Fetch-Site: cross-site` e `Origin` divergente), `:31-33` (Host ≠ origem → 503, anti-rebinding), `:66-70` (**sem senha + loopback → liberado**) | O CSRF por navegador está fechado: um POST `no-cors` de outro site traz `Origin`/`Sec-Fetch-Site` e recebe 403. A rota, porém, continua existindo. Em `npm run dev` sem `OPEN_LOVABLE_PASSWORD`, qualquer cliente **não navegador** em loopback (outro processo, extensão, dev server de app gerado) executa comando. O commit `5353be1` trocou o `split` por **`sh -c`**: a expansão `$(…)`, que o DeepSeek dizia não ocorrer (revisão 04, R2), agora ocorre. Em produção individual, a senha (32–512 caracteres) é obrigatória (`operator-access.ts:52-55`). No perfil conta, a rota dá 403 (`lib/identity/config.ts:25-27`). |
| **B2** | BLOCKER | **PERSISTE** (legado) | `app/api/apply-ai-code-stream/route.ts:221-223` (regex `<command>`), `:272` (`response` vem do corpo), `:293` (valida só tamanho), `:691-702` (`providerInstance.runCommand(cmd)`); chamado pela UI legada `app/generation/page.tsx` (busca de `api/apply-ai-code-stream`) | O navegador continua reenviando a "saída do modelo", e `<command>` vira shell no sandbox. **Corrigido no fluxo novo:** `lib/projects/generation.ts:18-34` só aceita `<file>`/`<delete>`, e o prompt proíbe comandos de shell (`:53`). O candidato só vira revisão no `accept` (`app/api/projects/route.ts:181-187`). |
| **B3** | BLOCKER | **MITIGADO** | `lib/security/input-validation.ts:61-76` (`normalizeProjectPath`: rejeita `..`, `.`, `\`, `:`, `%`, controles, `.git`, `.env*`, `.npmrc`, `.ssh`, `.aws`); aplicado em `apply-ai-code-stream:290` (`validateGeneratedFiles`), `e2b-provider.ts:92-94`, `vercel-provider.ts:76`, `lib/projects/generation.ts:22,27` | A validação é lexical. O próprio `SECURITY.md:27-28` diz que não protege contra corridas de symlink. Não há handle, `O_NOFOLLOW` nem reparse point. Para o ARGON (T2–T4), M23 continua sendo trabalho novo. |
| **C1** | CRITICAL | **MUDOU DE FORMA** | Legado: 24 arquivos e 185 ocorrências de `global.`/`globalThis.` (`git grep -c`); `conversation-state` continua global. `create-ai-sandbox-v2` não chama mais `terminateAll` ao criar (só `kill-sandbox/route.ts:38`). Registro limitado a 5 (`lib/sandbox/sandbox-manager.ts:13`). Fluxo novo: estado por projeto e workspace em SQLite, com `guard` de papel e de projeto (`lib/identity/request.ts:38-44`) | O defeito saiu do fluxo novo e ficou no legado. `SECURITY.md:4` reconhece que os globais legados são compartilhados entre sessões do operador. |
| **C2** | CRITICAL | **MITIGADO** | `e2b-provider.ts:144-147` (`validatePackages` + argv com aspas via `quoteShellArgument`, `--`); escrita via `files.write` após normalização (`:92-94`); restam `e2b-provider.ts:123` (`list_files("${directory}")`, valor padrão constante) e `lib/morph-fast-apply.ts:135,161` (heredoc em `bash -lc`, caminho morto quando o provider tem `writeFile`) | O único sink alcançável com entrada de atacante (`:202` na `main`) foi fechado. Os comandos, porém, passaram a ser **strings de shell por desenho** (`e2b-provider.ts:79` `commands.run(input)`; `vercel-provider.ts:70` `sh -c input`) — ver N1. |
| **C3** | CRITICAL | **MITIGADO** | `lib/security/input-validation.ts:45-55` (regex de nome npm do registro; recusa `git+`, `file:`, URL, flag); `--` antes dos pacotes (`e2b-provider.ts:147`, `vercel-provider.ts:124`, `detect-and-install-packages/route.ts:146`) | **Sem `--ignore-scripts`** (mesmas linhas). `--legacy-peer-deps` continua opcional por config. O `postinstall` de pacote legítimo, mas comprometido, roda no sandbox de nuvem (T5). O CI usa `npm ci --ignore-scripts` só para o próprio app (`ci.yml:25`). |
| H1 | HIGH | MITIGADO | Nenhum `Access-Control-Allow-Origin` em `app/` ou `lib/` (`git grep`: 0); todas as 48 rotas têm portão (middleware + `authorizeOperatorRequest`/`studioAccess`; webhook por HMAC) | **Não há rate limit** em geração ou sandbox, só em identidade (tabela `identity_rate_limits`). `SECURITY.md:19` admite. `apply-ai-code-stream:328-331` ainda cria/obtém sandbox pelo `sandboxId` do cliente. |
| H2 | HIGH | CORRIGIDO | `lib/security/internal-fetch.ts:4-16` (caminho `/api/<slug>`, origem de `getTrustedAppOrigin`, `redirect:'error'`); usado em `apply-ai-code-stream:471`, `generate-ai-code-stream:171,302,316,945,990` | O `Host:` forjado dá 503 antes (`operator-access.ts:31-33`). |
| H3 | HIGH | MITIGADO | `generate-ai-code-stream:73` (registra só o tamanho do prompt), `:1358` (comentário: código não vai para stdout); `publicErrorMessage` com redação (`input-validation.ts:115-119`); `lib/security/secret-content.ts` (redação central, `safeLogger`) | O legado ainda registra caminhos e tamanhos de arquivo (`apply-ai-code-stream:303-309`) e a pilha de erro do Firecrawl no log (`scrape-screenshot/route.ts:79`). A pilha não vai mais na resposta (conferido: `error.stack` só aparece em log). |
| H4 | HIGH | PERSISTE | `app/generation/page.tsx:2990-2992` (`JSON.stringify(scrapeData)` no mesmo canal da instrução) | No fluxo novo, o contexto entra rotulado "AUTHORIZED PROJECT DATA" (`lib/projects/generation.ts:55`), sem marca de não confiável. O impacto ali é menor porque não há ferramenta de execução. |
| H5 | HIGH | PERSISTE | `lib/file-search-executor.ts:89` `new RegExp(pattern,'i')` | Mesmo sink, alcançável pelo legado de edição. |
| H6 | HIGH | MITIGADO | `package.json`: `next 15.5.26`, `react`/`react-dom 19.1.9`, `overrides` (`postcss`, `prismjs`, `undici`); `engines.node >=22.18.0` | `audit/AUDIT_HARDENING_20260925.md:13` afirma `npm audit` = 0 em 2026-09-25. **NOT_TESTED** por mim. |
| M1 | MEDIUM | MITIGADO | `readJsonObject` com teto de 2 MiB e varredura de segredo (`input-validation.ts:7-36`) em 25 rotas; nenhum `request.json()` restante (`git grep`: 0); zod nas rotas novas | `validateCommand` só limita tamanho e NUL (`:38-43`): validar não restringe *o quê* executa. |
| M2 | MEDIUM | CORRIGIDO | `lib/ai/provider-manager.ts:23-36` (id válido, presente no catálogo e com credencial) | — |
| M3 | MEDIUM | MITIGADO | `lib/sandbox/command-result.ts` (exige `exitCode` inteiro); `check-vite-errors/route.ts:5-15` virou diagnóstico real; `sandbox-status/route.ts:9-18` usa diagnóstico | Restam `generate-ai-code-stream:1765` (`outcome:'success' // Assuming success`), `e2b-provider.ts:346` (falha de `npm install` vira aviso) e `vercel-provider.ts:323` ("Continuing without npm install"). |
| M4 | MEDIUM | CORRIGIDO | Resolvedor único `getProviderForModel` (`provider-manager.ts:22-23`) importado por `generate-ai-code-stream:2,70` e por `lib/projects/generation.ts` | — |
| M5 | MEDIUM | PERSISTE | `app/api/get-sandbox-files/route.ts:60` usa `global.activeSandbox` (v1) | A mistura v1/v2 continua no legado. |
| M6 | MEDIUM | MITIGADO | `generate-ai-code-stream:1254` `maxOutputTokens` (API v5) | `experimental_providerMetadata` continua em `:1273`. |
| M7 | MEDIUM | PERSISTE | `.env.example:25` (`=======`), `:36` (`AI_GATEWAY_API_KEY=…` ativo) | — |
| M8 | MEDIUM | CORRIGIDO | `get-sandbox-files/route.ts:60-63` (`stat -c %s`) | Confere com o item 12 do hardening. |
| M9 | MEDIUM | CORRIGIDO | Só `package-lock.json` versionado; `pnpm-lock.yaml` e `bun.lock` removidos | O CI usa `npm ci --ignore-scripts`. |
| M10 | MEDIUM | MUDOU DE FORMA | Destinos de saída agora: 12 provedores de LLM (`lib/settings/store.ts:14-26`), Vercel AI Gateway (`provider-manager.ts:46-51`), Morph, Firecrawl, `api.supabase.com`, `api.github.com`, API da Vercel, Web Speech do navegador (`components/VoiceInputButton.tsx:20-28`) | O transporte de provedor passou a ter controle real: HTTPS, recusa de IP privado, DNS validado na conexão, origem/caminho fixos, teto de bytes e tempo (`lib/ai/provider-transport.ts:6-72`). A superfície cresceu; o controle por destino também. |
| M11 | MEDIUM | MUDOU DE FORMA | Novo: `components/projects/ProjectPreview.tsx:37` (`sandbox="allow-scripts"`, sem `allow-same-origin` → origem opaca, `srcDoc`), validação de `postMessage` por `source`/`origin`/`channel` (`:21`); CSP `frame-ancestors 'none'` (`middleware.ts:26`). Legado: `app/generation/page.tsx:1614` (`allow-scripts allow-same-origin allow-forms allow-popups allow-modals`) | Correto no novo, igual no legado. |
| L1 | LOW | PERSISTE | `components/ui/shadcn/tooltip.tsx:93` (`__html: props.description`) | — |
| L2 | LOW | PERSISTE (ampliado) | As 27 rotas legadas continuam; 64 arquivos de `lib/` e 153 de `components/` sem caminho de produção (seção 1.3) | — |
| L3 | LOW | MITIGADO | `THIRD_PARTY_NOTICES.md` (Ollama, screenshot-to-code, pg, Supabase Auth, todos MIT, com notices em `docs/notices/`) | `LICENSE:3` continua "Copyright (c) 2024" sem titular. |
| L4 | LOW | PERSISTE | `.cursor/mcp.json` versionado (e `components/app/.cursor/`) | — |
| L5 | LOW | PERSISTE | `@anthropic-ai/sdk`, `groq-sdk`, `cors` com 0 importadores; `dotenv` passou a ser usado (`scripts/studio-supervisor.mjs:4`) | 3 de 4 continuam sem uso. |

### 2.1 Achados extras das revisões (Codex e DeepSeek) reconferidos

| Achado | Status | Evidência |
|---|---|---|
| Codex: injeção em `mkdir -p ${dirPath}` | CORRIGIDO | `apply-ai-code-stream/route.ts:644` `` mkdir -p -- ${quoteShellArgument(dirPath)} ``, e o caminho já normalizado |
| Codex: `kill-sandbox` sem auth | CORRIGIDO | `kill-sandbox/route.ts:12-13` + middleware |
| Codex: `clear-vite-errors-cache` sem auth | CORRIGIDO | `clear-vite-errors-cache/route.ts:10-11` + middleware |
| DeepSeek R6: filtro de config por nome exato | PERSISTE | `apply-ai-code-stream:539` filtra `vite.config.js` e `tailwind.config.js`, mas **não** `vite.config.ts` nem `tailwind.config.ts`; `.npmrc` agora é recusado por `normalizeProjectPath` |
| DeepSeek R10: `sandboxId` do cliente sem dono | PERSISTE | `apply-ai-code-stream:318-331` (`getProvider(sandboxId)` → global → `getOrCreateProvider(sandboxId)`) |

### 2.2 O que `audit/AUDIT_HARDENING_20260925.md` e `SECURITY.md` afirmam × o código

| Afirmação | Fonte | Confere? |
|---|---|---|
| #1 falha de `setupViteApp` não mata mais o sandbox anterior | `AUDIT_HARDENING:28` | Sim: `create-ai-sandbox-v2/route.ts:78` encerra só o `provider` criado |
| #2 registro LRU limitado a 5 | `:29` | Sim: `sandbox-manager.ts:13,20` |
| #3 `kill-sandbox` limpa o manager | `:30` | Sim: `kill-sandbox/route.ts:37-40` |
| #4 `detect-and-install-packages` valida e usa `--` | `:31` | Sim: `:90`, `:146` |
| #5 sem stack trace na resposta | `:32` | Sim (só log, `scrape-screenshot:79`) |
| #6 `publicErrorMessage` em 14 rotas | `:33` | Parcial: o helper existe (`input-validation.ts:115-119`); não contei as 14 |
| #7 Firecrawl com URL validada e opções limitadas | `:34` | Sim para a URL: `requireHttpUrl` em `scrape-website:19`, `scrape-url-enhanced:33`, `extract-brand-styles:10`; não li a allowlist de formatos |
| #8 `mkdir` com aspas | `:35` | Sim (`:644`) |
| #9 estado global limitado | `:36` | Sim: `lib/conversation/history.ts:6,12` (`MAX_MAJOR_CHANGES = 20`) |
| #12 `stat -c %s` | `:39` | Sim |
| "Nenhum achado CRITICAL/HIGH" | `:22` | **Não confirmo.** O próprio commit do PR #1 pôs `sh -c` em `run-command`. `<command>` vindo do cliente continua executado. Em dev sem senha, o portão é aberto para clientes locais. A auditoria de hardening avaliou com a premissa "operador confiável + sandbox de nuvem". O ARGON não pode adotar essa premissa (sandbox local). |
| Perfil conta desliga as rotas legadas | `SECURITY.md:5` | Sim: `lib/identity/config.ts:7,25-27` |
| Rejeita Host/Origin divergente e cross-site | `SECURITY.md:13` | Sim: `operator-access.ts:31-33, 62-65`; `lib/identity/http.ts:7-12` (perfil conta exige `Origin` igual e `application/json` em método inseguro) |
| Preview durável compila arquivos virtuais sem rodar scripts do projeto | `SECURITY.md:23` | Sim: `lib/projects/preview.ts:21`, `:90-93` (config Tailwind fixa da aplicação, nunca a do projeto), `:10-15` (allowlist de 10 pacotes) |
| Credenciais AES-256-GCM com AAD dono/provedor/versão | `SECURITY.md:65` | Sim: `lib/settings/store.ts:57-58, 93-96` |
| Caminho lexical, sem garantia contra corrida de symlink | `SECURITY.md:27-28` | Sim, honesto |
| Webhook, `/health` e `/ready` inacessíveis para sondas externas | `AUDIT_HARDENING:55-56` | Sim: webhook depende de `OPEN_LOVABLE_GITHUB_WEBHOOK_SECRET` (`webhooks/github/route.ts:4`) e do portão |

---

## 3. Problemas NOVOS introduzidos pela pilha

Escala da auditoria 04, com a ressalva da revisão DeepSeek (R4) aplicada: a coluna "app atual" separa o risco presente do risco de reaproveitar o componente no ARGON (sandbox local).

### HIGH

**N1 — Caminho de comando virou shell completo.**
Evidência: `run-command/route.ts:34-35` (`sh -c`), introduzido em `5353be1` (`git log -S"const args = ['-c', command]"`); `e2b-provider.ts:79` (`commands.run(input)`, string de shell); `vercel-provider.ts:70` (`sh -c input`). A validação é só de tamanho (`input-validation.ts:38-43`).
Cenário: `<command>` em resposta forjada ou induzida por injeção de prompt → `curl …$(cat …)` agora expande dentro do sandbox. App atual: execução arbitrária no sandbox de nuvem, por operador autenticado ou por cliente local em dev sem senha. ARGON: proibido (T24, "nenhuma execução por comando produzido pelo modelo").

**N2 — Portão aberto a qualquer processo local em desenvolvimento.**
Evidência: `operator-access.ts:66-70` (sem senha e com origem loopback → `null`, isto é, liberado); `start-studio.mjs:7` (padrão `127.0.0.1`), `:10` (aceita `--hostname` arbitrário; fora de loopback e sem senha → 503, `operator-access.ts:68`).
Cenário: um dev server de app gerado rodando na mesma máquina, ou qualquer processo local, faz `POST /api/run-command` sem `Origin` e sem `Sec-Fetch-Site`. Passa, porque a checagem cross-site só pega navegador. App atual: o efeito fica no sandbox de nuvem. ARGON: com execução local seria RCE no host (T10, T13). **Conclusão de desenho:** no Electron não pode existir servidor HTTP local como caminho de execução.

**N3 — SQL produzido pelo modelo aplicado no Supabase com token de gestão.**
Evidência: o prompt manda o modelo criar `supabase/migrations/*.sql` (`lib/backend/project-supabase.ts`, `supabaseGuidance`); `app/api/projects/route.ts:221-227` (`backendApply`: lê o arquivo da revisão salva e envia); `project-supabase.ts:130-135` (`POST https://api.supabase.com/v1/projects/<ref>/database/query` com `Bearer <token de gestão>`). Exige papel de **escrita**, não de admin (`route.ts:145`; `requireAdmin` só em `:159-161, 214`). O `projectRef` vem do `backend` gravado por qualquer escritor (`route.ts:198`; `saveProjectBackend` aceita qualquer ref de 20 caracteres, `project-supabase.ts:26-31, 50-56`). A aprovação é pelo **caminho**, não por um hash do SQL exibido.
Cenário: uma injeção de prompt num README faz o modelo escrever `DROP TABLE` numa migração. A auto-aplicação (N7) aceita a revisão, e o usuário clica "aplicar migração" sem ver o SQL. No perfil conta, um escritor poderia apontar `projectRef` para outro projeto acessível pelo token. Esse caminho está hoje bloqueado na prática, porque `/api/integrations` não está em `ACCOUNT_API_PATHS` (`identity/config.ts:7`) e o token não pode ser salvo nesse perfil. Mitigação acidental, não desenho. ARGON: M37 exige M26 com o texto literal aprovado e preso por digest.

**N4 — Conector secreto vira proxy público do segredo do usuário.**
Evidência: o prompt manda o modelo escrever Edge Functions que leem `Deno.env.get(...)` (`lib/connectors/project-connectors.ts:83-90`). O cliente gerado chama a função com `Authorization: Bearer SUPABASE_ANON_KEY` (`:71-75`), e a anon key é pública, embutida no app publicado. `pushConnectorSecrets` copia os segredos **do workspace inteiro** para o projeto Supabase de cada projeto (`:125-138`) e exige só papel de escrita (`route.ts:215-220`).
Cenário: o app publicado expõe `/functions/v1/openai`. Qualquer pessoa com a anon key (pública) chama a função e consome a chave do dono. Inferência sobre comportamento do Supabase (`verify_jwt` aceita a anon key como JWT válido): **NOT_TESTED**. ARGON: fora do MV-1. Se entrar, precisa de autenticação de usuário final na função e de escopo de segredo por projeto.

### MEDIUM

**N5 — Chave-mestra em arquivo ao lado do banco.** `lib/settings/store.ts:110-128`: `credentials.key` no `dataDirectory()`, criado com `0o600` (`:124`). No Windows esse modo não vira ACL (`NOT_TESTED`). Não há DPAPI/Keychain/libsecret. L4 do threat model exige cofre do SO: para o ARGON, trocar por `safeStorage` do Electron.

**N6 — Política de aprovação só no cliente e ligada por padrão.** `lib/projects/preferences.ts:15-18` (auto-aplicação ligada se não estiver `'off'` no `localStorage`); `components/projects/ProjectWorkspace.tsx:93-98` (o navegador chama `accept` sozinho). O servidor não sabe a política. Para edição de texto com revisão e "Desfazer", isso é compatível com o threat model §5 (editar texto: permitido). Não serve de modelo para ação com efeito externo, e o PR #11 o tornou padrão.

**N7 — Push ao GitHub sobrescreve um repositório existente de mesmo nome.** `lib/publish/github.ts:43-47` reaproveita o repositório se existir; `:57` cria a árvore **sem `base_tree`**; `:58` faz commit filho do atual. O novo commit apaga do repositório tudo que não está no projeto, sem confirmação. Recuperável pelo histórico Git.

**N8 — "Capacidades" sem caminho de produção.** 41 arquivos de `lib/` só são importados por testes (seção 5, linha 31). Exemplos: `runtime/runner/policy.ts` (container rootless), `lib/runtime/{service,policy,leases}.ts`, `lib/mcp/{client,catalog}.ts`, `lib/connectors/gateway.ts` (segredos num `Map` em memória, `:5`), `lib/persistence/postgres.ts`. É o mesmo padrão de M3 ("sucesso falso"), agora no nível de capacidade: `docs/` e os títulos `feat(pNN)` descrevem coisas que o app não usa.

**N9 — Compilação de conteúdo do modelo no processo do servidor.** `lib/projects/preview.ts:27-93`: esbuild, PostCSS e Tailwind rodam dentro do processo web/worker sobre arquivos gerados. O cache guarda até 16 resultados (`:111-112`). Há contenção de leitura (`realpath`), mas não há teto de CPU/tempo próprio (T16). No Electron, isso não pode rodar no processo main.

**N10 — Legado e novo no mesmo processo.** No perfil individual, as 27 rotas legadas ficam publicadas ao lado do fluxo durável. O fechamento só existe no perfil conta (`identity/config.ts:24-27`). Um caminho alternativo ao "broker" fica sempre disponível.

**N11 — `node:sqlite` como dependência de runtime.** `lib/projects/store.ts:4`, `scripts/recovery.ts:4`, `engines.node >=22.18.0`. A disponibilidade sem flag dentro do Node embutido na versão do Electron escolhida é **NOT_TESTED**.

### LOW

- **N12** — A descoberta local sonda `127.0.0.1:11434` e `:1234` a cada 30 s (`lib/ai/provider-catalog.ts:35-36, 64-65`), só no perfil individual e desligável (`:41-44`). No ARGON, precisa ser declarada ou opt-in (T10).
- **N13** — Entrada por voz usa a Web Speech API (`components/VoiceInputButton.tsx:20-28`). No Chromium o áudio vai ao serviço do fornecedor (T21). Precisa de consentimento declarado.
- **N14** — Webhook GitHub: `deliveries` em memória (`lib/git/provider.ts:6`), replay possível após reinício. Fail-closed sem segredo (`webhooks/github/route.ts:4`).
- **N15** — `OPEN_LOVABLE_ACCOUNT_ALLOW_LOOPBACK_PROVIDERS=1` deixa workspaces apontarem provedor para loopback (`lib/runs/worker.ts:25`; `lib/identity/request.ts:51`): SSRF opt-in.
- **N16** — Decodificação de imagem não confiável com `sharp` nativo (`lib/security/raster-input.ts:17-23`), bem limitada (`limitInputPixels`, `failOn:'warning'`, 8192 px, 2 decodificações simultâneas). Resta o risco do parser nativo.
- **N17** — UI, home e editor "estilo Lovable" (PRs #11 e #12, `b8d99e1`, `feebb44`; logo novo `9b610a5`). Não é licença de código, é risco de marca e de *trade dress* a avaliar antes de distribuir.

### Pontos verificados sem achado

- **Isolamento entre workspaces (perfil conta):** cada `studioAccess` resolve o workspace pelo projeto e confere a pertinência ativa a cada operação (`lib/identity/request.ts:27-44`). Os arquivos auxiliares (`backends/<id>.json`, `connectors/<id>.json`) são indexados por `projectId` e protegidos pelo `guard`.
- **Upload de ZIP:** recusa `..`, caminho absoluto, `\`, `:` e nomes sensíveis (`lib/projects/archive.ts:5,17`).
- **SSRF de provedor:** `lib/ai/provider-transport.ts:6-72`.
- **Backup:** CLI só do operador, nunca sobrescreve o destino, chave zerada no fim (`scripts/recovery.ts:8-32`).

---

## 4. O que a pilha já entrega que o ARGON pede

"Maturidade" = existe teste versionado. **Nenhum teste foi executado por mim** (`NOT_TESTED`). Outro agente roda a suíte neste mesmo worktree.

| Capacidade | Onde está (ponta) | Maturidade (teste) | Módulo ARGON | Serve como está / adaptar / conflita |
|---|---|---|---|---|
| Persistência de projeto (snapshot, mensagens, documentos, imagens) | `lib/projects/store.ts`, `lib/persistence/sqlite.ts`, `lib/projects/schema.ts` | `tests/project-store.test.ts`, `repository.test.ts`, `repository-api.test.ts`, `snapshot-shape.test.ts`, `e2e/projects.spec.ts` | M07/M08 | **Adaptar**: o projeto vive como JSON no SQLite, **não em disco**. O MV-1 pede arquivo real via broker para o dev server: falta materializar no disco por M23. |
| Checkpoints / desfazer | `revisions` com sha256 (`lib/persistence/sqlite.ts:41,54`), `restore` transacional (`:74-75`); UI "Desfazer" | `tests/project-workflow.test.ts`, `e2e/lovable-parity.spec.ts` (undo), `e2e/projects.spec.ts` | M33 | **Adaptar**: o checkpoint é do snapshot no banco. Falta checkpoint do disco antes da escrita e restauração byte a byte no disco. |
| Aprovação de execução | `lib/approvals/service.ts:14-50` (nonce, `actionDigest`), tipos só `connection` e `cost` (`lib/approvals/types.ts:3-4`); `accept` do candidato (`lib/runs/queue.ts:242`) | `tests/approved-resume.test.ts`, `run-budget.test.ts`, `e2e/durable-runs.spec.ts` | M26 | **Adaptar**: bom mecanismo (digest + nonce + expiração), cobertura estreita. A política de aplicar fica no cliente (N6). |
| Execução durável / retomada | `lib/runs/{queue,worker,state-machine,live-text}.ts`, `workers/agent-worker.ts` | `tests/durable-worker.test.ts`, `run-queue.test.ts`, `worker-process.test.ts`, `studio-supervisor.test.ts`, `roadmap/p07,p08,p11*.test.ts` | M10 (+M45) | **Adaptar para Electron**: o worker vira `utilityProcess` e o lease SQLite continua. Hoje o worker acha o trabalho por polling no SQLite. |
| Identidade / workspaces | `lib/identity/*`, `app/api/{auth,workspaces}` | `tests/identity-*.test.ts`, `identity-server/real-auth.test.ts`, `e2e/accounts.spec.ts` | M05 / M16 | **Conflita com o MV-1 desktop** (usuário único local). Referência para o admin web (T23). |
| Credenciais cifradas | `lib/settings/store.ts:49-103` (AES-GCM, AAD, chave presa ao destino) | `tests/credentials.test.ts`, `credential-audience.test.ts`, `e2e/credential-settings.spec.ts` | M17 | **Adaptar**: chave-mestra para `safeStorage`/DPAPI (N5). |
| Descoberta de modelos / provedores / IA local | `lib/ai/provider-catalog.ts` (Ollama/LM Studio `:35-36`), `provider-discovery.ts`, `provider-manager.ts`, `provider-transport.ts` | `tests/provider-discovery.test.ts`, `providers.test.ts`, `ai-gateway.test.ts` (detecção local), `provider-scope.test.ts`, `e2e/ai-settings.spec.ts` | M15, M11, M12, M14, M25 (provedor) | **Serve quase como está** no processo main. Precisa trocar a chave do cofre e declarar a sondagem local. |
| Preview | `lib/projects/preview.ts` (esbuild virtual, allowlist de 10 pacotes, CSP), `ProjectPreview.tsx:37` (iframe `allow-scripts`) | `tests/project-preview.test.ts`, `preview-cache.test.ts`, `e2e/visual-workflow.spec.ts` | M27/M28 | **Adaptar**: o MV-1 pede `WebContentsView` e dev server supervisionado. O compilador virtual serve como **modo fail-closed** ("preview estático sem rede", threat model §5 item 2) quando não há perfil para rodar dev server. |
| GitHub | `lib/publish/github.ts` | `tests/publish.test.ts` | M36 | Adaptar; corrigir N7. Fora do MV-1. |
| Supabase | `lib/backend/project-supabase.ts` | `tests/project-supabase.test.ts` | M37 | **Conflita** até haver aprovação com SQL literal (N3). Fora do MV-1. |
| Publicação | `lib/publish/{site,vercel,csp}.ts`, `app/p/[projectId]/route.ts` | `tests/publish.test.ts` | M39 | Adaptar (sem rota HTTP local). Fora do MV-1. |
| Templates | `lib/templates/starters.ts` (5 iniciais que compilam no preview), `private.ts`, `templates/react-vite/` | `tests/templates.test.ts`, `private-templates.test.ts` | M08 | **Serve** para o passo 1 da fatia (`templates/react-vite` tem `vite.config.ts` e lockfile). |
| Conectores (50) | `lib/connectors/{catalog,project-connectors}.ts` | `tests/connectors.test.ts`, `e2e/settings-connectors.spec.ts` | M38 | **Conflita** no desenho de segredo (N4). O catálogo serve de referência. |
| Backup / recuperação | `lib/projects/recovery.ts`, `scripts/recovery.ts` | `tests/backup-roundtrip.test.ts`, `recovery-cli.test.ts`, `recovery-budget.test.ts`, `identity-recovery.test.ts`, `e2e/recovery.spec.ts` | M08/M33 (+M43) | Adaptar: o comando vira ação do app com diálogo de arquivo. |
| Testes E2E (Playwright) | `playwright.config.ts` (servidor real + **provedor determinístico** `tests/fixtures/ai-gateway.mjs`), 12 specs em `tests/e2e/` (30 `test(`) | ver ao lado | M40 (cap. 11 do MV-1) | **Adaptar**: de `webServer` para `_electron.launch`. O fixture de provedor determinístico é exatamente o que a fatia pede. |
| Varredura de segurança do app gerado | `lib/security/app-scan.ts` | `tests/app-scan.test.ts` | M40/M48 | Serve como está (heurística declarada). |
| Edição visual (texto estático) | `lib/visual/{source-map,edits,comparison}.ts` + `lib/revisions/patches.ts` (patch com hash esperado) | `tests/visual-api.test.ts`, `visual-inputs.test.ts`, `visual-file-content.test.ts`, `e2e/visual-workflow.spec.ts` | M30 / M22 | Adaptar. Fora do MV-1. |
| Sandbox local (container rootless) | `runtime/runner/policy.ts`, `lib/runtime/*` | `tests/roadmap/p12.test.ts`, `p13.test.ts` | M24 (PARANOID) | **Só contrato**, sem chamador de produção (N8). Bom ponto de partida para o perfil PARANOID. |

---

## 5. Mapa de reaproveitamento revisto (ponta)

Contagem **por arquivo** (`git ls-files` = 822, cada arquivo numa única linha, primeira regra que casa; script de classificação descrito no cabeçalho):

| Classificação | Arquivos | Dos quais código de produto | Testes/CI/admissão |
|---|---|---|---|
| REUSE_DIRECT | **14** | 14 | — |
| MERGE_WITH_EXISTING_COMPONENT | **40** | 40 (UI shadcn/Radix) | — |
| REUSE_WITH_ADAPTATION | **266** | 149 | 117 (80 unit, 13 E2E+config, 1 CI, 23 admissão) |
| REWRITE | **17** | 17 | — |
| REFERENCE_ONLY | **250** | 101 | 149 (54 roadmap, 66 docs/audit/notices, …) |
| REJECT | **235** | 235 (192 marca/marketing) | — |
| BLOCKED_BY_LICENSE | **0** | — | — |
| **Total** | **822** | | |

Licenças: `LICENSE` MIT; tudo que foi copiado de terceiros também é MIT, com notice (`THIRD_PARTY_NOTICES.md`; `docs/notices/{OLLAMA_LICENSE,SCREENSHOT_TO_CODE_LICENSE,supabase-auth/LICENSE.txt,postgres/*}`). Nada fica bloqueado por licença. O risco de marca está em N17 (Firecrawl no legado, Lovable na UI nova).

| # | Componente / caminho | Arq. | Classe | Módulo ARGON | Esforço | Justificativa curta |
|---|---|---|---|---|---|---|
| 1 | `app/api/{run-command,run-command-v2,apply-ai-code,apply-ai-code-stream,install-packages,install-packages-v2,detect-and-install-packages}` | 7 | REJECT | — (M22/M24/M26 novos) | — | B2, N1, C3 |
| 2 | 13 rotas de ciclo de vida/diagnóstico do sandbox de nuvem (`create-ai-sandbox*`, `kill-sandbox`, `restart-vite`, `sandbox-*`, `*-vite-*`, `get-sandbox-files`, `create-zip`, `conversation-state`) | 13 | REJECT | — (M27/M29 novos) | — | nuvem + global (C1) |
| 3 | `generate-ai-code-stream`, `analyze-edit-intent` | 2 | REFERENCE_ONLY | M10 | — | o prompt é o ativo |
| 4 | Rotas Firecrawl (5) | 5 | REWRITE | M38 (+M25, M17) | M | adaptador opcional |
| 5 | Páginas `/generation`, `/builder`, `/clone`, `landing` | 4 | REJECT | — | — | substituídas pela UI de projeto |
| 6 | `lib/sandbox/{providers,sandbox-manager,factory,diagnostics}` | 5 | REJECT | — | — | nuvem |
| 7 | `lib/sandbox/{types,command-result,project-export}` | 3 | REUSE_WITH_ADAPTATION | M24 contrato / M08 export | P | `command-result` é bom; `types` precisa virar argv |
| 8 | Heurísticas legadas (`context-selector`, `edit-intent-analyzer`, `edit-examples`, `file-search-executor`, `file-parser`, `morph-fast-apply`, `build-validator`) | 7 | REFERENCE_ONLY | M10/M22/M30 | — | H5; revisão DeepSeek §4 |
| 9 | `middleware.ts`, `lib/security/{operator-access,internal-fetch}.ts` | 3 | REJECT | — (RPC M06 com capability) | — | o Electron não terá HTTP |
| 10 | Identidade/contas/workspaces (`lib/identity/*`, rotas `auth`/`workspaces`, páginas `login`/`invite`/`auth`/`workspaces`, `components/account`) | 20 | REFERENCE_ONLY | M05/M16 | — | desktop de usuário único |
| 11 | Postgres (`lib/persistence/postgres*`, `scripts/postgres.ts`, testes) | 10 | REFERENCE_ONLY | M08 (servidor futuro) | — | sem uso em runtime |
| 12 | Persistência SQLite (`lib/projects/{store,schema,archive,draft,preferences,scope-url,client}`, `lib/persistence/*` restante, `lib/contracts`) | 14 | REUSE_WITH_ADAPTATION | M07/M08/M33 | M | núcleo de dados e revisões |
| 13 | `lib/projects/{generation,images,visual-guidance}` | 3 | REUSE_WITH_ADAPTATION | M10 (+M50) | M | proposta como candidato, sem execução |
| 14 | `lib/projects/preview.ts`, `ProjectPreview.tsx` | 2 | REUSE_WITH_ADAPTATION | M27 (modo estático) / M28 | M | fail-closed sem rede |
| 15 | `lib/projects/recovery.ts`, `scripts/recovery.ts` | 2 | REUSE_WITH_ADAPTATION | M08/M33 | P | backup verificado |
| 16 | Execução durável (`lib/runs/*` exceto `http`, `lib/approvals`, `lib/budgets`, `lib/agent/repair`, `workers/`) | 15 | REUSE_WITH_ADAPTATION | M10/M26/M45 | M | → `utilityProcess` |
| 17 | `lib/runs/http.ts`, `app/api/v1/**`, `app/api/projects`, `app/api/project-images` | 12 | REWRITE | M06 | M | mesmos schemas zod, transporte RPC |
| 18 | `scripts/{start-studio,studio-supervisor,build-worker}.mjs` | 3 | REFERENCE_ONLY | M01 | — | o main do Electron é dono dos processos |
| 19 | `lib/agent/tools/registry.ts`, `lib/revisions/{patches,diff}.ts` | 3 | REUSE_WITH_ADAPTATION | M22/M33 | M | ferramentas de leitura + patch com hash esperado |
| 20 | `lib/settings/store.ts`, rotas `provider-settings`/`integrations`, formulários | 5 | REUSE_WITH_ADAPTATION | M17/M09 | P | trocar a chave-mestra (N5) |
| 21 | `lib/ai/*`, rotas `ai-models`/`ai-model-test`, `AIModelSelect` | 9 | REUSE_WITH_ADAPTATION | M15/M11/M12/M14/M25 | M | maior ganho da pilha para o ARGON |
| 22 | `lib/security/{secret-content,provider-content,raster-input,base64,app-scan}` | 5 | REUSE_DIRECT | M17/M48/M50/M40 | P | sem I/O de HTTP |
| 23 | `lib/security/{input-validation,data-paths}` | 2 | REUSE_WITH_ADAPTATION | M23 (camada lexical) | P | jail por handle é novo |
| 24 | `lib/visual/*` | 5 | REUSE_WITH_ADAPTATION | M30 | M | fora do MV-1 |
| 25 | Conectores (`lib/connectors/*`, rota, página, painel) | 11 | REUSE_WITH_ADAPTATION | M38 (+M17, M25, M26) | M | redesenhar segredo (N4) |
| 26 | Supabase (`lib/backend/*`, painel) | 9 | REUSE_WITH_ADAPTATION | M37 (+M26) | M | aprovação de SQL literal (N3) |
| 27 | Publicação (`lib/publish/*`, `app/p`, `PublishMenu`) | 6 | REUSE_WITH_ADAPTATION | M36/M39 | M | corrigir N7 |
| 28 | Templates (`lib/templates/*`, `templates/react-vite`, páginas) | 18 | REUSE_WITH_ADAPTATION | M08 | P | passo 1 da fatia |
| 29 | `runtime/runner/policy.ts`, `lib/runtime/*` | 5 | REUSE_WITH_ADAPTATION | M24 (PARANOID) | M | contrato sem chamador |
| 30 | `lib/mcp/*`, `lib/git/provider.ts` | 3 | REFERENCE_ONLY | M19/M35 | — | contrato |
| 31 | Contratos p12–p67 **sem caminho de produção** (resto dos não alcançáveis de `lib/`) | 41 | REFERENCE_ONLY | M18–M49 | — | N8 |
| 32 | Auxiliares alcançáveis (`lib/{collaboration,usage,artifacts,drafts,verification,observability,quotas,audit,knowledge,conversation}`, `lib/icons.ts`) | 11 | REUSE_WITH_ADAPTATION | M21/M33/M40/M42 | P | comentários, uso, export com proveniência, merge |
| 33 | Admissão de dependências (`scripts/admission-check.ts`, `lib/admission`, `docs/admission`) | 23 | REUSE_WITH_ADAPTATION | M48 (T19) | P | gate de supply chain já em CI |
| 34 | `lib/settings/workspace-knowledge.ts` | 1 | REUSE_WITH_ADAPTATION | M21 | P | — |
| 35 | UI nova (`components/projects/*`, `shell`, `settings`, `onboarding`, `app/projects`, `app/settings/*`, `app/integrations`, `app/page.tsx`, voz, tema) | 25 | REUSE_WITH_ADAPTATION | M03 (+M31, M49) | G | 6 de 11 em `components/projects` importam `next/*`; 8 chamam `fetch('/api…')` |
| 36 | Primitivos `components/ui/**` | 40 | MERGE_WITH_EXISTING_COMPONENT | M04 | M | 0 de 39 importam `next/*` |
| 37 | Marca/marketing (Firecrawl e efeitos, `(home)`, ícones, pixi, `public/`, fontes, `colors.json`, `atoms/`, logos) | 192 | REJECT | — | — | marca de terceiro |
| 38 | Componentes legados (`SandboxPreview`, `HMRErrorDetector`, `CodeApplicationProgress`, inputs de geração) | 5 | REFERENCE_ONLY | M03/M27/M29 | — | — |
| 39 | Utilitários puros (`lib/utils.ts`, `hooks/`, `utils/`) | 9 | REUSE_DIRECT | M03/M04 | P | — |
| 40 | `types/`, `config/` | 4 | REFERENCE_ONLY | M07/M09 | — | — |
| 41 | `styles/`, Tailwind, PostCSS, `globals.css`, `layout.tsx` | 25 | REFERENCE_ONLY | M04 | — | — |
| 42 | Testes de unidade/contrato (`tests/*` fora de `roadmap`/`e2e`) | 80 | REUSE_WITH_ADAPTATION | M40/M48 | M | sementes do harness de segurança |
| 43 | E2E Playwright + config | 13 | REUSE_WITH_ADAPTATION | M40 (→ `_electron`) | M | fixture determinístico |
| 44 | `tests/roadmap/*` | 54 | REFERENCE_ONLY | M48 | — | testam contratos sem uso |
| 45 | `.github/workflows/ci.yml` | 1 | REUSE_WITH_ADAPTATION | M48/ops | P | — |
| 46 | `docs/`, `audit/`, `README`, `SECURITY`, `THIRD_PARTY_NOTICES`, `LICENSE` | 66 | REFERENCE_ONLY | M46/NOTICE | — | — |
| 47 | `packages/create-open-lovable` | 8 | REJECT | — | — | — |
| 48 | Config de build (`package.json`, lock, `tsconfig`, `eslint`, `next.config`, `.env.example`, `.gitignore`, `.cursor`) | 8 | REFERENCE_ONLY | M01 | — | build novo |
| 49 | `scripts/` restantes | 2 | REFERENCE_ONLY | — | — | — |
| 50 | Rotas HTTP operacionais (`health`, `ready`, `webhooks/github`) | 3 | REJECT | — (M35 para Git) | — | sem HTTP no desktop |

### 5.1 O que mudou em relação ao mapa de 38 linhas da auditoria 04

- **Unidade de contagem:** a 04 contava componentes (38 linhas, sem número de arquivos). Aqui são 50 linhas e 822 arquivos contados um a um.
- **O núcleo virou reaproveitável.** Na 04, persistência, checkpoint, supervisor, cofre e preview não existiam ou eram REWRITE. Agora existem e entram como REUSE_WITH_ADAPTATION (linhas 12–16, 19–21, 28). O argumento central da seção 8.2 da 04 ("o que se aproveita é pequeno e periférico") **deixou de valer** para a ponta: 149 arquivos de código de produto entram com adaptação.
- **Rebaixados em relação à 04:** `provider-manager.ts`, `sandbox/types.ts` e as heurísticas `context-selector`/`file-search-executor`. O `provider-manager` foi reescrito e agora é usado (entra na linha 21). `sandbox/types` continua com `runCommand(string)` (linha 7, com adaptação). As heurísticas ficam como REFERENCE_ONLY (acolhendo a revisão DeepSeek §4).
- **Sem mudança:** rotas de execução e de sandbox REJECT, marca REJECT, primitivos shadcn MERGE, `create-open-lovable` REJECT.
- **Novas categorias:** identidade/Postgres (REFERENCE_ONLY para desktop), contratos de roadmap sem uso (REFERENCE_ONLY, N8), testes e CI reaproveitáveis (antes não existiam).

---

## 6. Qual commit deve ser a base da branch do ARGON

Premissas do proprietário: o fork é a base, não haverá repositório novo, nada inseguro é preservado por compatibilidade e não haverá execução arbitrária por rota HTTP nem por comando do modelo.

| | (i) `main` 69bd93b | (ii) ponta `e50c9b3` | (iii) intermediário `7a5155d` (cabeça de `manus`: hardening #9 + correção de dependências do preview, antes de #10–#14) |
|---|---|---|---|
| O que se ganha | Superfície mínima e já auditada (04) | Tudo: persistência, revisões e desfazer, worker durável, aprovações, cofre, preview fail-closed, **12 provedores + IA local**, 5 templates que compilam, UI de projeto com desfazer, publicação/GitHub/Supabase/conectores, 148 testes + CI | Persistência, revisões, worker, aprovações, cofre, preview virtual, hardening, 4 provedores + gateway, testes e CI |
| O que se perde | Todo o trabalho do proprietário (154 commits) | — | Descoberta de modelos e IA local (PR #10, M14/M15), home chat-first, templates iniciais, UI de desfazer/duplicar, painel de publicação: tudo teria de voltar por cherry-pick de até 28 commits sem merge (`git rev-list --no-merges --count manus..ponta`) com conflito em `components/projects/*` e `lib/ai/*` |
| Dívida/risco herdado | 27 rotas sem portão, B1–B3, C1–C3 originais | As 27 rotas (com portão), N1–N17, incluindo N3/N4/N6/N7 vindos de #11–#14 e da UI "Lovable" (N17); 41 contratos mortos | As 27 rotas (com portão), N1, N2, N5, N8–N11; sem N3/N4/N6/N7/N17 |
| Coerência com o threat model | Nenhuma: tudo é REWRITE | Mesma do (iii) no núcleo. O que (ii) acrescenta fora do MV-1 (Supabase, conectores, publicação) conflita até ganhar M26 | Melhor que (ii) na superfície. O núcleo é igual |
| Revisão | — | 13 PRs abertos e 108 commits sem PR | Os mesmos 108 commits sem PR; 8 PRs abertos (#1–#8); o #9 já está mergeado |

### Recomendação: **(ii) a ponta `e50c9b3`**

1. O que o MV-1 precisa e só existe depois do hardening está todo em #10–#12: templates que compilam (`b697f20`, passo 1 da fatia), desfazer na UI (`1af0c8f`), catálogo multiprovedor com IA local (`ee05aa7`, `b2b69ae`, `ac59a36`), compilação uma vez por revisão (`82a55ff`). Partir de (iii) obriga a recriar ou cherry-pickar isso com conflito.
2. O que (ii) traz de pior está em **módulos separados e fora do MV-1**: `lib/backend/project-supabase.ts`, `lib/connectors/*`, `lib/publish/github.ts`, a auto-aplicação. Eles podem ser postos em quarentena (seção 7.4) e corrigidos (N3, N4, N7) antes de entrar no produto. Partir de (ii) e apagar custa o mesmo que partir de (iii) e cherry-pickar, só que sem conflito.
3. Escolher (ii) não aceita o legado. O primeiro commit da branch do ARGON **remove** as 7 rotas de execução, instalação e escrita (linha 1 do mapa) e põe em quarentena o resto do legado. O princípio "nada inseguro por compatibilidade" é cumprido por remoção, não pela escolha do commit.

**Contra-argumento mais forte (a favor de (iii)):** a auditoria de hardening cobriu até `manus`. Os PRs #10–#14 nunca foram auditados e trazem os HIGH N3 e N4, o padrão de aprovação no cliente (N6), a sobrescrita no GitHub (N7) e a UI que imita o Lovable (N17). Uma base menor e mais auditada é mais fácil de defender, e o que #10–#12 acrescentam ao MV-1 (templates, desfazer na UI, catálogo) é pequeno em linhas.
**O que me faria mudar para (iii):** (a) se o proprietário pretende reescrever ou fazer squash dos PRs #10–#14 antes do merge; nesse caso a ponta vai mudar e basear o ARGON nela gera rebase repetido; ou (b) se a semelhança visual com o Lovable for vetada juridicamente antes do primeiro release, o que torna REJECT boa parte da UI de #11/#12 de qualquer forma.
**Ressalva que vale para as três opções:** o fork é público (auditoria 04, §8.1). Qualquer branch do ARGON nele nasce pública (T22/T23). A decisão D-16 do proprietário mantém o fork; esse risco precisa ser aceito por escrito ou resolvido por espelho privado (revisão DeepSeek §5.4). Não é objeto desta escolha de commit.

---

## 7. Caminho de migração para Electron a partir de `e50c9b3`

Regra: **nenhum servidor HTTP local como caminho de execução.** O renderer fala com o processo main por preload e RPC tipado com capability (M02/M06). O preview é `WebContentsView` em partição isolada, sem preload (M27/L6).

### 7.1 As rotas na ponta: 48 em `app/api` + 1 em `app/p` = 49

| Grupo | Rotas | Nº | Destino no Electron |
|---|---|---|---|
| Legado: execução, instalação, escrita | `run-command`, `run-command-v2`, `apply-ai-code`, `apply-ai-code-stream`, `install-packages`, `install-packages-v2`, `detect-and-install-packages` | 7 | **Removidas no 1º commit.** `install_dependency` e `project_script` passam a ser ferramentas do broker com `--ignore-scripts`, M24 e M26 |
| Legado: sandbox de nuvem e diagnóstico | `create-ai-sandbox`, `create-ai-sandbox-v2`, `kill-sandbox`, `restart-vite`, `sandbox-status`, `sandbox-logs`, `monitor-vite-logs`, `report-vite-error`, `check-vite-errors`, `clear-vite-errors-cache`, `get-sandbox-files`, `create-zip`, `conversation-state` | 13 | Removidas na fase 2 → `PreviewSupervisor` (M27) e `ConsolePipe` (M29) no main |
| Legado: geração | `generate-ai-code-stream`, `analyze-edit-intent` | 2 | Removidas na fase 2; o prompt vira referência para M10 |
| Legado: scrape (Firecrawl) | `scrape-url-enhanced`, `scrape-screenshot`, `extract-brand-styles`, `search`, `scrape-website` | 5 | Desligadas na fase 2; reescritas depois como adaptador opcional M38 no main |
| Projetos e execução durável | `projects`, `project-images`, `v1/projects`, `v1/runs`, `v1/runs/[runId]` + `accept`, `approval`, `cancel`, `events`, `export`, `v1/backends` | 12 | **Portadas para RPC** (fase 3): mesmos schemas zod (`app/api/projects/route.ts` `schema`; `lib/runs/http.ts`). `events` (SSE) vira stream por `MessagePort` |
| Configuração e credenciais | `provider-settings`, `integrations`, `connectors`, `ai-models`, `ai-model-test` | 5 | RPC com capability "settings" só na janela de configurações; segredos nunca voltam ao renderer |
| Identidade | `auth`, `workspaces` | 2 | Fora do desktop (M05) |
| Operação | `health`, `ready`, `webhooks/github` | 3 | Removidas; Git vira M35 no main |
| Publicação local | `app/p/[projectId]` | 1 | Protocolo `argon-pub://` só leitura, ou arquivo exportado |

### 7.2 O que vira serviço do processo main (atrás de RPC)

1. **ProjectStore** (M07/M08): `lib/projects/store.ts`, `lib/persistence/sqlite.ts`, `schema.ts`, `archive.ts`, `recovery.ts`. Rodam no main ou num `utilityProcess` de dados. O diretório de dados vem de `app.getPath('userData')`. Verificar `node:sqlite` no Node do Electron (N11). Plano B: `better-sqlite3`, com rebuild nativo.
2. **Materializador de disco** (novo, M22+M23): no `accept`, o snapshot aceito é escrito na pasta do projeto pelo jail por handle (checkpoint antes, `temp + rename`), usando `normalizeProjectPath` como **primeira** camada.
3. **Supervisor de runs** (M10): `lib/runs/{queue,worker}.ts` e `lib/projects/generation.ts` num `utilityProcess` (substitui `workers/agent-worker.ts` e `scripts/studio-supervisor.mjs`). Eventos por `MessagePort`, não por polling HTTP.
4. **Catálogo e transporte de provedores** (M15/M11/M12/M14/M25): `lib/ai/*` no main; a chave vem de `CredentialStore` com chave-mestra em `safeStorage` (N5).
5. **Aprovações** (M26): `lib/approvals/*`. A política de aplicar automaticamente passa do `localStorage` para o main (N6), com perfil por projeto.
6. **Preview** (M27/M28): dois modos.
   - **Estático (fail-closed):** `compileProject` num `utilityProcess` com teto de tempo (N9). O HTML é servido por protocolo próprio a um `WebContentsView` com `partition: persist:argon-preview-<id>`, sem preload, `setWindowOpenHandler(deny)` e permissões negadas.
   - **Dev server:** Vite de `templates/react-vite` lançado pelo `PreviewSupervisor` sob M24, porta efêmera, prontidão por stdout **e** HTTP. Bloqueado (BLOCKED) sem perfil compatível (threat model §5).

### 7.3 O que do renderer React se aproveita

- `components/ui/**` (0 de 39 com `next/*`): direto no renderer Vite.
- `components/projects/*` (11), `app/settings/*`, `app/page.tsx`: trocar `next/navigation`/`next/link` (6 de 11 em `components/projects`) por roteador SPA, e `fetch('/api…')` (8 de 11) por `rpc.invoke(...)`. Os pontos de troca já estão concentrados em `lib/projects/client.ts` e `lib/runs/client.ts`.
- `ProjectPreview.tsx` deixa de usar `<iframe srcDoc>`: o renderer passa a pedir ao main que mostre ou posicione o `WebContentsView`.

### 7.4 Como impedir que o código novo importe o legado

1. **ESLint `no-restricted-imports`/`no-restricted-modules`** em `apps/desktop/**` (ou na pasta nova escolhida): proibir `next`, `next/*`, `@e2b/*`, `@vercel/sandbox`, `@/app/**`, `@/lib/sandbox/providers/**`, `@/lib/sandbox/sandbox-manager`, `@/lib/morph-fast-apply`, `@/lib/security/operator-access`, `@/lib/security/internal-fetch`, `@/lib/identity/**` e os 41 contratos da linha 31.
2. **dependency-cruiser no CI** (o `ci.yml` já existe): regra `forbidden` de `^apps/desktop` para `^app/`, `^middleware\.ts`, `^lib/sandbox/(providers|sandbox-manager|factory)`, mais regra "sem órfão em produção" para pegar módulo só de teste anunciado como capacidade (N8).
3. **Gate de grep no CI:** `child_process`, `spawn`, `exec`, `utilityProcess.fork` e `http.createServer`/`.listen(` só podem aparecer em `apps/desktop/main/{sandbox,preview}/**`. Qualquer outro lugar falha o build.
4. **Teste de capability (M48, T13):** o renderer chama 100% dos canais RPC sem capability e todos são negados. O preview tenta `window.argon`, `require` e `postMessage` para o main e todos falham.

### 7.5 Ordem de desligamento

| Fase | O que sai | Por quê nessa ordem |
|---|---|---|
| 0 (1º commit da branch) | As 7 rotas do grupo "execução, instalação, escrita"; `app/generation`, `app/builder`; o botão "Clonar URL" que leva a `/generation` | Elimina B2, N1 e N2 no produto antes de qualquer outra coisa. O fluxo `/projects` não depende delas (busca de chamadores: só `app/generation/page.tsx` e as próprias rotas) |
| 1 | `backendApply` e `connectorSecretsPush` desligados (atrás de feature flag desligada) até M26 com SQL literal; auto-aplicação passa a ser padrão do servidor | Fecha N3, N4 e N6 |
| 2 | As 13 rotas de sandbox, as 2 de geração e as 5 de scrape; `lib/sandbox/providers`, `sandbox-manager`, `factory`, `morph-fast-apply`; dependências `@e2b/code-interpreter`, `@vercel/sandbox`, `@mendable/firecrawl-js`, `@anthropic-ai/sdk`, `groq-sdk`, `cors` | O legado fica sem caminho; o CI garante que nada o importa |
| 3 | `app/api/projects`, `v1/**`, configurações: substituídos por RPC no main; o renderer usa o cliente RPC | Fim do HTTP como transporte de dados |
| 4 | `middleware.ts`, `operator-access`, `internal-fetch`, `start-studio`, `studio-supervisor`, `next` | Sem servidor Next. O build do renderer passa a ser Vite |

---

## 8. Primeira fatia vertical comprovável (base `e50c9b3`)

**Fluxo:** prompt → broker → dev server local → preview → checkpoint → desfazer.

| Passo | Módulo | Da ponta entra | Novo |
|---|---|---|---|
| 1. Criar projeto do template | M08 | `templates/react-vite/` (com `vite.config.ts`, lockfile); `lib/templates/starters.ts`; `ProjectStore.create`/`repository.save` (`lib/persistence/sqlite.ts`) | pasta do projeto sob a raiz do jail; materialização inicial pelo broker |
| 2. Chat envia prompt | M03 → M02 → M06 | `components/projects/ProjectWorkspace.tsx` (coluna de chat de 400 px, `:165`), com `fetch` trocado por RPC; `lib/projects/client.ts`, `lib/runs/client.ts` | preload expõe só `rpc.invoke('run.create', …)` e uma assinatura de eventos |
| 3. Supervisor chama 1 provedor | M10/M11/M15/M17 | `lib/runs/{queue,worker}.ts`, `lib/projects/generation.ts` (`requestFrozenModel`, `proposedSnapshot`), `lib/ai/{provider-manager,provider-catalog,provider-transport}.ts`, `lib/settings/store.ts` | `utilityProcess`; chave-mestra em `safeStorage` |
| 4. Broker aplica | M22 → M23 → M33 | `normalizeProjectPath` (`input-validation.ts:61-76`), `applyPatchSet` (`lib/revisions/patches.ts:7`), `accept` (`lib/runs/queue.ts:242`), revisão SQLite (`sqlite.ts:41,54`) | jail por handle; **checkpoint do disco antes** da escrita; `temp + rename`; recusa registrada de `../` |
| 5. Dev server local | M24 + M27 | `templates/react-vite` (script `dev`); `lib/runtime/policy.ts` como referência de limites | `spawn` do Vite com Job Object, `--port 0`, prontidão por stdout e HTTP; BLOCKED sem perfil BALANCED |
| 6. Preview | M27/M28 | modo estático de reserva: `lib/projects/preview.ts` | `WebContentsView` com partição, sem preload, `setWindowOpenHandler(deny)` |
| 7. Desfazer | M33 | `repository.restore` (`sqlite.ts:74-75`), botão "Desfazer" da UI | restauração do disco byte a byte a partir do checkpoint; o HMR reflete |
| 8. Prova | M40 | `tests/fixtures/ai-gateway.mjs` (provedor determinístico), `tests/e2e/projects.spec.ts` e `lovable-parity.spec.ts` (undo) como base | spec `_electron.launch` com sha256 do arquivo antes e depois do desfazer, mais o caso negativo `path_outside_jail` (esboço da auditoria 04, §9.2) |

Critério de aceite: o spec passa 3 vezes seguidas em máquina limpa. O log do broker mostra 2 escritas e 1 recusa. Nenhuma porta aberta além da do dev server da sessão. Nenhum arquivo de `app/api/**` no bundle do Electron.

---

## 9. O que NÃO foi verificado

1. **Nada foi executado:** nem instalação, nem build, nem `tsc`/`eslint`, nem testes (outro agente roda a suíte neste worktree), nem o app. Todo "existe teste" na seção 4 é presença de arquivo, não resultado.
2. **`npm audit`/OSV** da ponta: só a afirmação do relatório de hardening (0 vulnerabilidades em 2026-09-25).
3. **Comportamento real** do portão com navegadores atuais (Private/Local Network Access), do `sh -c` nos SDKs E2B/Vercel, e se `commands.run` do E2B usa shell. Esta última é inferência pela forma de string; não abri `node_modules`.
4. **Supabase:** se `verify_jwt` aceita a anon key nas Edge Functions (N4) e o alcance do token de gestão entre projetos (N3). É conhecimento externo, não testado.
5. **Windows:** efeito de `0o600` e de `mkdirSync(..., {mode:0o700})` em ACL (N5); `assertSafeDataAncestors` contra junction (`lib/security/data-paths.ts` não foi lido inteiro).
6. **`node:sqlite` dentro do Electron** (N11).
7. **Leitura integral:** não li por completo `app/generation/page.tsx` (3.958 linhas), `generate-ai-code-stream` (1.826), `apply-ai-code` (811), `lib/runs/queue.ts`, `lib/identity/service.ts`/`store.ts`, `lib/projects/recovery.ts`, `lib/projects/archive.ts`, `lib/visual/source-map.ts` nem os 41 contratos do roadmap (só os que cito).
8. **Script de alcançabilidade:** só resolve imports estáticos com caminho relativo ou `@/`. Import dinâmico por variável, `require` montado em runtime e referência por string (por exemplo `next.config.ts` `serverExternalPackages`) não são vistos. A contagem 113/64 pode subestimar módulos alcançáveis. Os 41 da linha 31 foram conferidos por nome só por amostra (runtime, mcp, gateway, postgres).
9. **Classificação por arquivo:** é regra de caminho, primeira que casa. Arquivos de uma mesma pasta herdam a classe da pasta, então pode haver arquivo pontual mal classificado dentro de uma linha.
10. **Autoria** dos 108 commits de `manus` e motivo de não haver PR: não investigados.
11. **Marca e trade dress Lovable/Firecrawl** (N17): não é avaliação jurídica.
12. **Documentos ARGON:** li Plano §5–§7, threat model completo, matriz de módulos (ID/nome/camada) e 09-10 §1.3. Não reli ADRs nem os demais artefatos de `auditoria/`.
