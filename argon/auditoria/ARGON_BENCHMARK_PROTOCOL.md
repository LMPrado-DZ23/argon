# ARGON — PROTOCOLO DE BENCHMARK COMPETITIVO

**Regra zero:** número sem protocolo é opinião. Nenhum resultado é publicado sem
`hardware`, `versão`, `modelo`, `orçamento`, `data` e `n`.

**Regra um:** separar **desempenho do produto** de **desempenho do modelo**. Um app melhor
construído com um modelo pior perde a tarefa; isso não é falha do produto e precisa ser
reportado em coluna separada.

**Regra dois:** concorrente não medido = `NOT_VERIFIED`. Não estimar, não "achismo".

---

## 1. Hardware e ambiente de referência

| Item | Referência mínima | Referência alta |
|---|---|---|
| CPU | 4 vCPU moderno | 8 vCPU |
| RAM | 16 GB | 32 GB |
| Disco | SSD NVMe | SSD NVMe |
| SO | Windows 11 24H2 | macOS 14 / Ubuntu 24.04 |
| Rede | 100 Mbps estável | 500 Mbps |
| GPU (local) | nenhuma | 12 GB VRAM |

Cada execução registra: modelo de CPU, RAM, disco, GPU, SO, versão do ARGON, versão do
concorrente, modelo de IA, temperatura de rede (latência medida para o provedor).

---

## 2. Projetos de referência (PR-01..PR-08)

| ID | Projeto | O que exercita | Critério de sucesso |
|---|---|---|---|
| PR-01 | Landing page profissional | UI, responsivo, SEO básico, acessibilidade | página funcional, 0 erro de console, axe sem violação crítica |
| PR-02 | Dashboard responsivo | dados, gráficos, estados, tabela | navega em 3 breakpoints sem quebra |
| PR-03 | CRM com autenticação e banco | auth, autorização, CRUD, RLS | login funciona, isolamento por usuário comprovado |
| PR-04 | ERP multi-módulo | roteamento, permissões, formulários, volume | 5 módulos navegáveis, sem regressão entre módulos |
| PR-05 | API com autenticação e testes | backend puro, contrato, testes | suíte de API passa; auth rejeita acesso indevido |
| PR-06 | Projeto existente com bugs | leitura de código, diagnóstico, correção pontual | 3 bugs corrigidos sem regressão |
| PR-07 | Full-stack com deploy | integração, build, deploy, rollback | publicado com smoke test e rollback ensaiado |
| PR-08 | Multi-serviço Docker | compose, front+API+db, health | compose sobe, front consome API, derruba limpo |

Cada projeto tem: especificação congelada, commit inicial (quando aplicável), seed de dados,
e critérios objetivos de aceite. Nada é ajustado no meio da medição.

---

## 3. Métricas e como medir

| Métrica | Definição operacional | Instrumento | n |
|---|---|---|---|
| Tempo até primeira aplicação funcional | do "enter" no pedido até o app responder no preview com o fluxo principal | cronômetro do harness + trace | 5 |
| Tempo até primeira prévia | do start ao primeiro paint útil | probe + `performance.timing` | 5 |
| Latência HMR (save→repaint) | do write do agente ao paint | observer no preview | 20 |
| Qualidade visual | rubrica cega 1–5 (5 avaliadores) + axe | formulário + axe-core | 5 |
| Qualidade do código | lint, typecheck, complexidade, duplicação, cobertura | eslint/tsc/eslint-cq | 1 |
| Taxa de sucesso | tarefas concluídas sem intervenção humana | harness | 20 |
| Correções necessárias | nº de retrabalhos até aceite | log de tarefas | 20 |
| RAM | pico durante a tarefa | Process Explorer / ps | 5 |
| CPU | média e pico | idem | 5 |
| Instalador | bytes e tempo de instalação (máquina limpa) | medidor + cronômetro | 3 |
| Custo por tarefa | tokens × preço + chamadas de ferramenta | telemetria do ARGON | 20 |
| Recuperação de falha | % de tarefas retomadas com sucesso após kill -9 | harness | 10 |
| Segurança | harness T1..T24 | suíte | 1 |
| Acessibilidade | violações axe por severidade | axe | 5 |
| Facilidade de uso | tarefa com usuário leigo (tempo + erros) | teste moderado | 5 usuários |
| Portabilidade | exportar e rodar fora do ARGON | script | 1 |
| Full-stack | PR-03/04/05/07/08 aprovados | harness | 1 |

---

## 4. Normalização

- Mesma máquina, mesma rede, mesma hora do dia quando possível (latência de provedor varia).
- Mesmo modelo quando o concorrente permite; quando não permite, registrar o modelo usado e
  comparar **produto** separadamente de **modelo**.
- Mesmo orçamento de tokens por tarefa (ex.: 200k) quando aplicável.
- Custo reportado em USD com a tabela de preço vigente na data.
- Tempo de fila do provedor registrado (não é culpa do produto, mas afeta o número).

---

## 5. Estatística e apresentação

- Reportar **mediana** e **p95**, não média isolada.
- Reportar `n`, dispersão e condições.
- Diferença só é "superioridade comprovada" se: mediana melhor em ≥20% **e** p95 não pior
  que 10% **e** n ≥ 5 **e** intervalo não sobreposto (ou teste de Mann-Whitney p < 0,05).
- Empate é empate. Não inflar.

---

## 6. Enfrentando concorrentes

| Situação | O que fazer |
|---|---|
| Concorrente acessível e licenciado | medir, reportar versão e data |
| Concorrente exige assinatura paga | declarar `NOT_VERIFIED` e documentar por que não mediu |
| Concorrente sem exportação | medir o que é público; não inferir interno |
| Concorrente muda rápido | repetir a medição na data do release e arquivar a anterior |

Jamais comparar número medido do ARGON com número de marketing de concorrente.

---

## 7. Linha de base do Nexus

`[STATIC_CONFIRMED]`: instalador 269,56 MB, 920 MB instalado, 173 canais IPC,
42 ferramentas MCP, 2.475 arquivos, sem assinatura.
`[NOT_VERIFIED]`: startup, RAM, latência de HMR, taxa de sucesso, recuperação — dependem de
auditoria dinâmica (bloqueada). **Não usar esses números como comparação** até medir.

O que já se pode afirmar sobre o ARGON sem medir o Nexus: metas absolutas do Plano V3 §15
(startup ≤ 3,0 s p95, RAM ≤ 600 MB, primeira prévia ≤ 75 s p95). Elas não são "vitória
sobre o Nexus"; são metas do produto.

---

## 8. Artefatos

```
docs/benchmarks/
  2026-XX-XX/<projeto>/<sistema>/
    config.json      hardware, versões, modelo, orçamento, data
    runs.json        n execuções com tempos e custos
    result.json      mediana, p95, dispersão, veredito
    artifacts/       screenshots, traces, logs, vídeos
    notes.md         o que deu errado e por quê
```

Sem esse diretório, o resultado não existe para fins de gate.
