# ARGON — Universal AI App Builder by DZ23

Aplicativo desktop em que uma pessoa sem conhecimento de programação cria, evolui, testa,
versiona e publica aplicações reais conversando com uma IA, com o preview real ao lado do chat.

> **Estado em 2026-12-10: em construção, Fase 0 (decisões e provas de risco).**
> Nenhuma capacidade do ARGON está implementada ainda (0 de 64 requisitos de paridade, 0 de 32 de
> superioridade, 0 de 6 gates). O que existe neste repositório é (1) o código herdado do Open
> Lovable, que é a base, e (2) o planejamento completo do ARGON na pasta [`argon/`](argon/README.md).
> Este README descreve o **destino** e como chegar lá — não um produto pronto.

Se você é uma IA ou um agente de código: leia [`AGENTS.md`](AGENTS.md) antes de qualquer coisa.

---

## O que o ARGON vai ser

- **Desktop (Electron), Windows primeiro.** Chat à esquerda (~30%), preview real à direita (~70%),
  divisor redimensionável, projetos em abas, tema escuro e claro.
- **Um orquestrador único.** O usuário conversa com um agente; por trás, especialistas e provedores
  diferentes. Modos: Conversar, Planejar, Construir, Auditar, Executar Goal.
- **Projetos reais, full-stack.** Arquivos no disco do usuário, dev server local supervisionado,
  preview real, edição visual e por código, Git, bancos (Supabase e outros), testes e deploy.
- **Broker de ferramentas.** O modelo nunca recebe acesso direto a disco ou shell. Toda leitura,
  escrita e execução passa por ferramentas com autorização por modo, aprovação, checkpoint e
  auditoria. Desfazer uma tarefa inteira volta os arquivos byte a byte.
- **Isolamento fail-closed.** Sem o isolamento exigido pelo perfil do projeto, a operação é
  bloqueada — nunca degradada em silêncio.
- **IA universal.** 30 alvos de inferência em quatro famílias: CLI oficial delegado, SDK, API HTTP
  e modelo local. O login é sempre o do próprio provedor; o ARGON nunca lê credencial de outro app.

Requisitos, arquitetura e ameaças estão em [`argon/`](argon/README.md).

## De onde parte

Este repositório é um fork de [firecrawl/open-lovable](https://github.com/firecrawl/open-lovable)
(MIT), evoluído por uma pilha de PRs até a branch `feat/connectors` (commit `e50c9b3`), que é a
**base** do ARGON. A base é um app **Next.js com servidor**, não o desktop descrito acima.

| A base já tem | Onde |
|---|---|
| Projetos persistentes em SQLite, com revisões e restauração | `lib/projects`, `lib/persistence` |
| Worker durável com fila, lease e journal | `lib/runs`, `workers/` |
| Aprovação de execução por digest | `lib/approvals` |
| Credenciais cifradas (AES-GCM) | `lib/settings`, `lib/security` |
| Catálogo de provedores, com IA local (Ollama, LM Studio) | `lib/ai` |
| Preview virtual em origem isolada | `lib/projects/preview.ts` |
| Templates que compilam | `templates/react-vite`, `templates/react-supabase` |
| Testes: ~414 de unidade/contrato e 35 E2E com provedor determinístico | `tests/` |

| A base ainda tem, e o ARGON remove ou refaz | Situação |
|---|---|
| Rotas HTTP que executam comando e instalam pacote | saem no primeiro commit de produto |
| Tag `<command>` da resposta do modelo virando execução | idem |
| Sandbox só em nuvem (E2B, Vercel); nenhum sandbox local | substituído pelo sandbox local do ADR-002 |
| SQL do modelo aplicado no Supabase; conectores expostos | em quarentena até passar pelo broker |
| Servidor Next como transporte | substituído por RPC tipado no processo main |

Detalhe com `arquivo:linha`: [`argon/docs/handoff/05-auditoria-delta-ponta-da-pilha.md`](argon/docs/handoff/05-auditoria-delta-ponta-da-pilha.md).
O README anterior, do app herdado, está em [`docs/README-open-lovable-legado.md`](docs/README-open-lovable-legado.md).

## Como rodar o que existe hoje (a base herdada)

Requer Node ≥ 22.18 e npm ≥ 10.

```bash
git clone https://github.com/LMPrado-DZ23/argon.git
cd argon
git switch argon/dev
npm ci
npm run check        # admissão + lint + typecheck + testes + build (~5 min)
npm run dev          # sobe o studio herdado em 127.0.0.1
```

Baseline medida em `e50c9b3` (Windows 11, Node 26.13): `npm run check` verde, 414 testes;
E2E 34 passam e **1 falha já existente** (`tests/e2e/visual-workflow.spec.ts:9`, só na suíte
completa). Evidência: [`argon/docs/goal/evidence/BASELINE-PONTA-e50c9b3.json`](argon/docs/goal/evidence/BASELINE-PONTA-e50c9b3.json).

Aviso de segurança: enquanto as rotas de execução existirem, rode só em `127.0.0.1`, com senha de
operador configurada, e nunca exponha a porta na rede.

## Caminho de construção

| Fase | Entrega | Gate |
|---|---|---|
| F0 | 5 ADRs e 6 spikes (preview, path jail, checkpoint+journal, isolamento, protocolo de CLI, benchmark) | G1 |
| F1 | Monorepo `apps/desktop` + `packages/*` dentro deste repositório, RPC tipado, estado, shell do chat | — |
| F2 | Broker + agente + chat; **MV-1**: criar página, pedir mudança, ver no preview, desfazer | G2 |
| F3–F9 | Preview multi-serviço, edição visual, histórico, Git, multiprovedor, backends, anexos/voz/skills | G3 |
| F10–F12 | Testes, acessibilidade, deploy, orquestração, instalador e release | G4, G5 |

Estimativa do plano: 271–363 dev-dias. Não é compromisso de prazo.
Onde o trabalho está agora: [`argon/docs/goal/NEXT_ACTION.md`](argon/docs/goal/NEXT_ACTION.md).

## Contribuir

- Branch de integração: `argon/dev`. Nunca commitar direto na `main` nem na `argon/dev`.
- Trabalho em `argon/f<fase>-<item>`, com PR para `argon/dev`.
- Quem implementa não é o único revisor. Nenhum item é dado como pronto sem teste executado e
  evidência em `argon/docs/goal/evidence/`.
- Regras completas, inclusive para agentes de IA: [`AGENTS.md`](AGENTS.md).

## Licença e atribuição

MIT — ver [`LICENSE`](LICENSE). Derivado de [firecrawl/open-lovable](https://github.com/firecrawl/open-lovable);
o aviso de copyright original é mantido. Atribuições de código reaproveitado em
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md). ARGON é desenvolvido em clean room em relação a
produtos proprietários usados como referência funcional: nenhum código, prompt, marca ou asset deles
entra neste repositório.
