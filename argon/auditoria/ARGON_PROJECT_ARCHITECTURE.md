# ARGON — ARQUITETURA DO PROJETO

**Versão:** 1.0 · 2026-12-10 · Complementa o Plano Master V3.2 (§4 e §5).
**Natureza:** especificação. Nenhum diretório foi criado, nenhum stub, nenhuma dependência
instalada. A árvore existe em `ARGON_PROJECT_TREE.txt`; a matriz em
`ARGON_MODULE_RESPONSIBILITY_MATRIX.csv`; o grafo em `ARGON_MODULE_DEPENDENCY_GRAPH.md`.

---

## 1. Princípios

1. **Uma responsabilidade por módulo.** Se dois módulos precisam mudar juntos sempre, são um.
2. **Dependência aponta para baixo** na ordem topológica; aresta invertida é ciclo e falha
   no gerador.
3. **Interface pública explícita.** Nenhum import atravessa diretório por caminho relativo.
4. **Segurança é base, não feature.** `M17` (cofre) e `M23`–`M26` (jail, sandbox, egress,
   aprovação) não dependem de nenhum módulo de produto.
5. **O modelo não tem mãos.** Só `M22` (broker) alcança o mundo; runtimes recebem ferramentas
   por injeção.
6. **Cliente e back-office são aplicações distintas.** `M05` não é importado pelo cliente.

---

## 2. Camadas

| Camada | Módulos | Papel | Pode depender de |
|---|---|---|---|
| `app` | M01–M05 | shell Electron, preload, renderer, design system, admin | core, agent, security, preview, ops |
| `core` | M06–M09, M22, M45 | contratos, estado, projetos, broker, goal | security, data |
| `security` | M17, M23–M26 | cofre, jail, sandbox, egress, aprovação | apenas contratos |
| `runtime` | M11–M15 | adapters de provedor e catálogo | security (cofre), core (contrato) |
| `agent` | M10, M18–M21, M49, M50 | supervisor, orquestração, MCP, skills, memória, voz, anexos | core, runtime, security |
| `preview` | M27–M29 | supervisor, probe, diagnóstico | security |
| `visual` | M30–M32 | edição visual, editor, terminal | preview, broker |
| `data` | M33–M34 | checkpoints, time-travel | core, security |
| `git` | M35–M36 | git, github | security, data |
| `backend` | M37–M38 | Supabase e adaptadores | security, ops |
| `ops` | M39, M42–M44 | deploy, telemetria, updater, instalador | security, quality |
| `quality` | M40–M41, M48 | testes, benchmark, suíte de segurança | preview, security |
| `docs` | M46–M47 | documentação, assets, painel | — |

---

## 3. Fluxo de uma tarefa (o caminho que importa)

```
renderer (M03) → preload (M02) → RPC (M06) → supervisor (M10)
   → runtime escolhido (M11..M14)  ← catálogo (M15) + cofre (M17)
      → broker (M22)  → [jail (M23) | sandbox (M24) | egress (M25) | aprovação (M26)]
         → mutação + checkpoint (M33)
            → diagnóstico (M29) volta ao agente
   → eventos → renderer → preview (M27) atualiza
```

Regra: nenhuma seta desse fluxo pode ser contornada. Runtimes não escrevem; preview não
executa comando; terminal passa por M24.

---

## 4. Fronteiras de segurança (por módulo)

| Fronteira | Módulo | Garantia | Limite declarado |
|---|---|---|---|
| Cofre | M17 | segredo só sai para a chamada; filhos não herdam env | não impede uso legítimo do segredo pelo processo autorizado |
| Path | M23 | handle + `O_NOFOLLOW` + reparse | link em volume de rede é caso de teste, não garantia |
| Processo | M24 | job object/cgroup, teto, kill | CLI delegado **não** é contido por padrão |
| Rede | M25 | allowlist, anti-SSRF/rebinding | proxy obrigatório em modo não elevado |
| Aprovação | M26 | ação sensível exige decisão | não substitui checkpoint |
| Preview | M27 | partição isolada, sem preload, sem IPC | rede do app depende do projeto |
| MCP | M19 | capabilities + allowlist | MCP vê o que o host entrega |
| Admin | M05 | RBAC + MFA, fora do cliente | — |

---

## 5. Fases e ordem de construção

A ordem de implementação segue a topologia: primeiro contratos e segurança, depois runtime,
depois broker, depois preview/visual, depois backends e qualidade.

| Fase | Módulos que entram |
|---|---|
| F0 | M23 (spike), M41 (harness), ADRs |
| F1 | M01–M04, M06–M09, M46 |
| F2 | M10, M11, M17, M22, M26, M33, M42 |
| F3 | M24, M25, M27–M29, M32, M48 |
| F4 | M30, M31 |
| F5 | M34, M45 |
| F6 | M35, M36 |
| F7 | M12–M16 |
| F8 | M37, M38 |
| F9 | M19–M21, M49, M50 |
| F10 | M39, M40 |
| F11 | M18 |
| F12 | M05, M43, M44 |

---

## 6. Rastreabilidade

- Cada um dos **96 requisitos** aponta para **um** módulo primário (CSV, coluna Requisitos).
- O painel mostra módulos, fase e contagem de requisitos; o progresso por módulo é derivado
  do estado dos requisitos — não existe indicador paralelo.
- Plano Master §4 descreve a arquitetura macro; este documento é o nível de diretório e
  arquivo. Divergência entre os dois é corrigida no Plano, não aqui.

---

## 7. Dependências proibidas (regras duras)

| De | Para | Por quê |
|---|---|---|
| runtime (M11–M14) | broker (M22) | runtime recebe ferramentas; não as cria |
| renderer (M03) | main (M01) direto | só via preload/RPC |
| admin (M05) | renderer (M03) | aplicações separadas |
| preview (M27) | IPC/renderer | view sandboxed, sem ponte |
| qualquer | cofre (M17) por caminho indireto | segredo só pela interface |
| git (M35) | biblioteca GPL linkada | Git é processo, não biblioteca |
| skill/MCP (M19–M20) | credencial do host | herança proibida |

---

## 8. Anti-padrões

1. Módulo "utils" genérico que importa de tudo (vira ciclo).
2. Dois módulos para a mesma responsabilidade (ex.: dois checkpoints).
3. Renderer com acesso a `fs`/`net`.
4. Preview com preload para "facilitar".
5. Terminal no renderer.
6. Admin dentro do cliente.
7. Scaffold criado a partir desta árvore **antes** da autorização — proibido.

---

## 9. Verificação automática

`painel/gerar-arquitetura.py` gera os quatro artefatos e **falha** se:

- houver dependência para módulo inexistente;
- houver ciclo (ordenação topológica);
- algum dos 96 requisitos ficar sem módulo.
