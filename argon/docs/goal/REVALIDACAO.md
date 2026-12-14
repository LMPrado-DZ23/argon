# REVALIDAÇÃO DE VALIDADE — PARTE 1 do START_GOAL

Data: 2026-12-10 · Executada uma vez, dentro de P0.6 · Somente leitura (nada instalado, nenhuma
credencial lida, nenhuma API paga chamada).

As tabelas completas, linha a linha, no formato
`item | fonte | data | versão observada | resultado | evidência | impacto | próxima ação`:

| Seção | Arquivo | Agente (modelo) | Linhas | VERIFIED | CHANGED | NOT_VERIFIED | BLOCKED |
|---|---|---|---|---|---|---|---|
| 1.1 versões · 1.5 ambiente | `revalidacao/1.1-versoes-ambiente.md` | coleta (Haiku) | 38 | 35 | 1 | 2 | 0 |
| 1.2 licenças | `revalidacao/1.2-licencas.md` | licenças (Sonnet) | 28 | 18 | 7 | 3 | 0 |
| 1.3 APIs · 1.4 autenticação · 1.6 D01..D12 | `revalidacao/1.3-1.4-1.6-apis-auth-deps.md` | APIs/auth (Sonnet) | 49 | 25 | 4 | 16 | 4 |
| **Total** | | | **115** | **78** | **12** | **21** | **4** |

Os números acima são os relatados pelos agentes; o orquestrador não reexecutou cada consulta.

## O que MUDOU e exige decisão antes de usar (CHANGED → ADR)

| # | Item | O que o plano assumia | O que se observou | Onde decide |
|---|---|---|---|---|
| C1 | Electron | 44 | 45.7.0 no registro | ADR-001 |
| C2 | TypeScript / openai / @google/genai | — | majors novos (7.0.2 / 7.72.0 / 3.9.0) | ADR-001, ADR-003 |
| C3 | bolt.diy (M24, M25) | `app/lib/provider`, `functions/` | caminhos não existem mais; há `app/lib/modules` (MIT confere) | matriz OSS |
| C4 | Gemini CLI (P04, M27) | login Google OU chave | desde 2026-06-18 não atende gratuito nem AI Pro/Ultra; substituído pelo Antigravity CLI | ADR-003; P04 → PARTIAL |
| C5 | opencode (M28) | `sst/opencode`, "a confirmar" | canônico agora `anomalyco/opencode`, MIT | matriz OSS |
| C6 | litellm (M31) | MIT | MIT fora de `litellm/enterprise/` (licença própria) | não importar essa pasta |
| C7 | ai-bridge (M36) | sem licença | sem arquivo LICENSE; README declara MIT | segue só leitura |
| C8 | dz23-subagents-universal-mcp (M37), arena (M38) | AUTORIZACAO_NECESSARIA | públicos, LICENSE MIT, titular "DZ23" | proprietário confirma (B-05) |
| C9 | Ollama (P11/P12) | sessão/retomada = SIM | camada OpenAI-compatível é sem estado; sem `tool_choice` | ADR-003: histórico no cliente |
| C10 | Claude Code `-p` com assinatura (P01) | headless usa a sessão do usuário | `--bare` (sem OAuth) "will become the default for -p", sem data | ADR-003; risco R1 |
| C11 | Termos para embutir Claude Code | não confirmado | exige Commercial Terms; proíbe oferecer login claude.ai, intermediar credencial, modificar binário, revender uso. Login do próprio usuário no binário intocado é permitido | ADR-003; B-04 |
| C12 | OpenAI | Chat Completions | Responses é o recomendado; Assistants encerrada em 2026-08-26 | ADR-003: adapter não só de Chat Completions |

## Bloqueios externos confirmados

| Dep. | Bloqueio | Estado hoje | Efeito |
|---|---|---|---|
| D01 | B-01 | Hyper-V não consultável sem elevação; VM com snapshot não testada | G6 segue NOT_VERIFIED |
| D02 | B-02 | sem licença do Nexus | idem |
| D04 | B-04 | sem parecer sobre termos dos CLIs; licenças de código registradas | API como caminho padrão |
| D05 | B-03 | 0 certificados de assinatura; `signtool` fora do PATH | instalador sem assinatura, declarado |

## Não verificado (não pode ser usado como base)

- Baseline registrado: Node v26.13.0 (não confirmado como LTS); observação desta execução: v26.13.1. A versão local não substitui a versão embutida no Electron.
- Binário pré-compilado do better-sqlite3 para o ABI do Electron 45.
- Redistribuição do executável do Claude Agent SDK no instalador (licença remete aos Commercial Terms, não lidos).
- Uso dos 4 CLIs por app de terceiros / redistribuição — sem fonte primária.
- `smart-web-search` (M39): README diz MIT, sem arquivo LICENSE.
- Famílias sem fonte primária lida: xAI, Mistral, Qwen, NIM, Cerebras, Together, Fireworks, Hugging Face.
- Supabase Management API como cliente público (PKCE só "recomendado"; redirect de loopback não documentado).
- Os 30 alvos individuais: ficam para a homologação da F7 (12 testes cada). A revalidação cobriu famílias.

## Ambiente-alvo observado

Windows 11 Pro 10.0.26300 x64 · baseline node v26.13.0 (observado v26.13.1) · pnpm 12.16.1 · npm 11.20.0 · git 2.56.0 ·
python 3.13.17 · Docker 29.10.1 · WSL2 (Ubuntu, docker-desktop) · GPU RTX 4060 Laptop 8 GB ·
CLIs no PATH no baseline: claude 2.1.325, codex 0.169.0, gemini 0.71.1, copilot 1.0.117 · observação F0.6: Codex CLI 0.172.0 · Ollama instalado, servidor parado.

## Para o spike F0.6

CLI com protocolo estruturado mais bem documentado: Codex, `codex app-server` (JSON-RPC por
stdio, esquema gerável com `codex app-server generate-json-schema`); partes experimentais —
fixar versão e gerar o schema como artefato. Segundo: `claude -p --output-format stream-json`.

## Regra

Esta revalidação não se repete sem motivo declarado. F0.8 só consolida e verifica mudanças desde hoje.
