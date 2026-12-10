# ARGON — PREVIEW ENGINE V3.0

Evolui o `ARGON_NEXUS_PREVIEW_ENGINE.md` (V1) sem descartar nada dele. A V3 acrescenta
multi-serviço, framework adapters homologados, auth em preview, inspeção de rede,
recuperação de órfãos, perfis de isolamento e critérios de aceite ampliados.

---

## 1. O que a V1 já estabelecia (mantido)

- `WebContentsView` com partição própria, sandbox, `window.open` negado, permissões negadas.
- Bounds vindos do renderer; captura offscreen; suspensão nativa.
- Porta efêmera via `listen(0)`; prontidão por anúncio em stdout (com strip de ANSI).
- Detecção de framework (next/tanstack/react-router) e mapa de rotas por análise textual.
- **Lacuna observada no alvo:** sem job object, sem health check HTTP, sem egress → órfão
  possível, dev server sem anúncio não sobe, rede aberta. `[STATIC_CONFIRMED]` para a
  ausência dos mecanismos; **`NOT_VERIFIED`** para a consequência de órfão em execução.

## 2. O que a V3 adiciona

| # | Recurso | Motivo |
|---|---|---|
| 1 | Supervisor **por serviço**, não por projeto | app full-stack = front + API + worker |
| 2 | Suporte a **Docker Compose** como serviço composto | multi-serviço real |
| 3 | **Prontidão tripla** (stdout + HTTP + TCP) | funciona sem anúncio |
| 4 | **EgressGuard** com allowlist e anti-SSRF/rebinding | o alvo não filtra rede |
| 5 | **Inspeção de requisições** (método, URL, status, tempo, tamanho) | diagnóstico real |
| 6 | **Auth em preview** (cookie/localStorage/roteiro de login) | testar área autenticada |
| 7 | **Framework adapters** homologados (20 stacks) | compatibilidade provada |
| 8 | **Recuperação de órfãos** no startup | o alvo não trata |
| 9 | **Perfis de isolamento** por projeto | casa com THREAT_MODEL_V3 |
| 10 | **Diff visual** e baseline por tarefa | regressão visual |
| 11 | **Seleção de elemento** integrada à edição visual | base do S07 |
| 12 | **Preview responsivo** com presets e rotação | desktop/tablet/celular |

---

## 3. Arquitetura

```
PreviewSupervisor
├─ ProjectRuntime(projectId)
│   ├─ ServiceRuntime("web")     dev server front
│   ├─ ServiceRuntime("api")     back (opcional)
│   ├─ ServiceRuntime("worker")  opcional
│   └─ ServiceRuntime("compose") docker compose (perfil PARANOID)
├─ ServiceRuntime
│   ├─ Spawn: job object + env saneado + cwd jailed + teto recurso
│   ├─ Probe: announced | http | tcp  (backoff 100ms → 2s, máx 90s)
│   ├─ Port: determinística por hash(projectId,service) com fallback efêmero
│   ├─ ConsolePipe: stdout/stderr + console-message + exception + fail-load
│   ├─ Egress: allowlist do projeto (+ hosts declarados)
│   └─ Lifecycle: start/stop/restart/suspend/resume + kill-on-close
├─ ViewRuntime
│   ├─ WebContentsView (partition persist:argon-preview-<projectId>)
│   ├─ Bounds do renderer + DPI + device emulation (390/768/1280/1536)
│   ├─ RouteTracker (Navigation API + mapa estático)
│   ├─ NetworkInspector (webRequest)
│   ├─ CaptureWorker (capturePage, full page, diff)
│   └─ ElementPicker (overlay injetado — só em modo seleção)
└─ Diagnostics (tipado): compile | runtime | http | network | missing-package | timeout
```

---

## 4. Framework adapters (S25) — homologação obrigatória

| Grupo | Stacks | Como inicia | Status de homologação |
|---|---|---|---|
| Front SPA | Vite+React, Vue, Svelte, Angular | script `dev` + probe | F3 (obrigatório) |
| Meta-framework | Next.js (app/pages), Nuxt, Astro | script `dev` + rota | F3 (obrigatório) |
| Estático | HTML, HTML+CSS+JS | servidor próprio embutido | F3 (obrigatório) |
| Node API | Express, Fastify, NestJS | script `dev`/`start` + health | F3/F10 |
| Python | FastAPI, Django, Flask | venv + uvicorn/manage | F8 (opcional no 1.0) |
| PHP | Laravel | `php artisan serve` | F10 (opcional) |
| Go/Rust/.NET | net/http, axum, ASP.NET | `go run`, `cargo run`, `dotnet run` | F10 (opcional) |
| Multi-serviço | Docker Compose | `docker compose up` | F3 (obrigatório no perfil PARANOID) |
| Mobile | Expo (web preview) | `expo start --web` | F10 (opcional) |

Regra: framework sem homologação aparece como **"não homologado"** na UI, nunca como
"suportado". O adapter declara: comando de dev, porta, padrão de rota, sinais de prontidão,
método de build.

---

## 5. Estados e recuperação

| Situação | Comportamento |
|---|---|
| Dev server não anuncia URL | probe HTTP assume; se falhar, diagnóstico `timeout` com log |
| Porta ocupada | tenta a porta determinística; se `EADDRINUSE`, efêmera; registra escolha |
| HMR cai | fallback `reload()` com debounce 300 ms; 3 falhas → restart do serviço |
| Serviço morre | restart automático (máx 3) → diagnóstico `service-down` |
| App fecha | kill job object; varredura de órfãos no próximo start |
| App crasha | no startup, matar processos marcados como órfãos do próprio ARGON |
| Projeto inativo | suspend (view oculta) e, após N minutos, stop com restart rápido |
| Build quebrado no start | manter última view válida + overlay de erro (não tela branca) |

---

## 6. Critérios de aceite (AC-01..AC-14)

```
AC-01  Vite+React: start ≤ 4 s; primeira pintura ≤ 6 s (máquina de referência)
AC-02  Next app router: ≥95% das rotas reais mapeadas, incluindo dinâmicas
AC-03  Erro de compilação → painel em ≤ 2 s com arquivo e linha
AC-04  Fechar o app com 3 previews ativos → 0 processo órfão
AC-05  Egress: 100% das requisições fora da allowlist negadas e registradas
AC-06  20 trocas de projeto sem vazar view, sessão ou porta
AC-07  Captura full-page gera PNG válido
AC-08  Preview sobrevive a restart do dev server disparado pelo agente
AC-09  Multi-serviço: front + API acessíveis; health agregado correto
AC-10  Compose com 3 serviços sobe e derruba limpo
AC-11  Área autenticada: roteiro de login funciona e cookie persiste na sessão do projeto
AC-12  Inspeção mostra método/URL/status/tempo de 100% das requisições do app
AC-13  Seleção de elemento devolve identificador estável para o editor visual
AC-14  Diff visual detecta mudança de cor com limiar configurável e 0 falso positivo em
       página estática
```

---

## 7. Riscos específicos

| Risco | Mitigação |
|---|---|
| Dev server sem anúncio e sem health | configuração explícita `preview.url`/`preview.health` no manifesto do projeto |
| Service worker antigo | `clearStorageData` no restart forçado |
| WebSocket/HMR atravessando proxy | não intermediar tráfego; egress é filtro, não proxy |
| Compose lento no Windows | perfil PARANOID exige WSL2; timeout maior e aviso |
| Element picker quebrando app do usuário | overlay em shadow DOM isolado, sem tocar no DOM do app |
| Memória com 3 projetos | LRU + suspend + teto por serviço |
