# ARGON — DEPENDÊNCIAS EXTERNAS E BLOQUEIOS

Registro do que o projeto **precisa de fora** para avançar, o que acontece se faltar, qual é
a alternativa e em que estado está. Bloqueio localizado não paralisa o projeto: a coluna
"segue sem isso" diz o que continua executável.

---

## 0. Mapa de nomenclatura (D↔B)

As dependências externas usam D##; os bloqueios do Goal usam B-##. Correspondência:

| Dependência | Bloqueio | Assunto |
|---|---|---|
| D01 | B-01 | VM isolada para auditoria dinâmica do Nexus |
| D02 | B-02 | licença do Nexus |
| D04 | B-04 | licença/termos dos CLIs delegados |
| D05 | B-03 | certificado de assinatura |

Demais D## (D03, D06..D12) não têm bloqueio correspondente: são pendências de conta
ou ambiente, registradas no próprio arquivo.

## 1. Bloqueios atuais

| # | Dependência | Estado | Afeta | Segue sem isso | Alternativa |
|---|---|---|---|---|---|
| D01 | VM Windows isolada + snapshot para auditoria dinâmica do Nexus | **BLOQUEADO** | C-01..C-18; alegações de superioridade que dependem de medir o Nexus | todo o planejamento e todo o desenvolvimento do ARGON | Hyper-V local; WSL2 com VM aninhada; máquina física dedicada; nuvem com snapshot |
| D02 | Licença válida do Nexus | **BLOQUEADO** | fluxo completo do alvo (licença, quota, admin) | paridade baseada em estática | nada — não se contorna licenciamento |
| D03 | Conta em provedor de IA (qualquer um) | **PENDENTE** | teste real de agente e benchmark | spikes locais (Ollama) e mocks determinísticos | modelo local; chave do proprietário; crédito de teste |
| D04 | Confirmação de licença dos 4 CLIs delegados e do SDK | **PENDENTE (F0)** | distribuição do produto | integração por API apenas | parecer jurídico; API como caminho padrão |
| D05 | Certificado de assinatura de código | **PENDENTE (decisão do proprietário)** | SmartScreen, confiança, update | desenvolvimento e testes assinados localmente | Azure Trusted Signing; EV; adiar assinatura e declarar |
| D06 | Docker Desktop / WSL2 na máquina do usuário | **CONDICIONAL** | perfil PARANOID, compose, PR-08 | perfis BALANCED/PERMISSIVE | degradação declarada na UI |
| D07 | GPU para modelo local | **CONDICIONAL** | S02/S28 em qualidade | nuvem com chave | CPU com modelo menor e aviso |
| D08 | Conta GitHub (device flow) | **PENDENTE** | F6 (publicar, worktree remota) | todo o resto | Git local apenas |
| D09 | Conta Supabase ou Postgres | **PENDENTE** | F8 | backend SQLite local | Postgres self-hosted |
| D10 | Conta de deploy (Vercel/Netlify/Cloudflare/etc.) | **PENDENTE** | F10 (publicação) | deploy Docker local / self-host | Coolify local |
| D11 | Acesso ao repositório `dz23-subagents-universal-mcp` (licença não confirmada) | **AUTORIZACAO_NECESSARIA** | F11 | orquestração própria | pedir autorização expressa ao proprietário; se concedida, avaliar por módulo |
| D12 | Termos de uso por provedor (automação, redistribuição) | **A VERIFICAR (F0)** | camada 2 (CLI delegado) | camada 1 (API) | API como padrão, CLI como opção que o usuário habilita |

---

## 2. Dependências técnicas do produto (não são bloqueios, são decisões)

| Item | Por que existe | Se faltar no usuário | Estratégia |
|---|---|---|---|
| Node.js | runtime de projeto | download sob demanda ou embarcado | decidir após medir (F1) |
| Git | versionamento | download sob demanda ou isomorphic-git | decidir após medir (F6) |
| Docker | isolamento forte e compose | perfis degradados | declarar |
| Python | projetos Python e ferramentas | download sob demanda | F8 |
| PHP/Ruby/Go/Rust/.NET | stacks opcionais | instalação guiada | F10 |
| whisper.cpp | voz local | API de transcrição | hash pinado |
| Playwright + browsers | E2E e testes gerados | testes indisponíveis | download sob demanda |

**Regra:** não remover runtime necessário só para reduzir tamanho. Se a medição mostrar que
embarcar Git+Node custa 240 MB, a decisão é "sob demanda com verificação de hash", não
"cortar funcionalidade".

---

## 3. Dependências de verificação (precisam acontecer na F0)

| # | Verificação | Método | Saída |
|---|---|---|---|
| V01 | licença e versão dos 18 repositórios | API do GitHub + LICENSE | `ARGON_OSS_REUSE_MATRIX.csv` atualizada |
| V02 | licença do Claude Agent SDK e do binário embarcado | documento oficial | ADR de distribuição |
| V03 | termos de automação de cada CLI | documento oficial | linha em `providers/verificacao.md` |
| V04 | protocolo headless de cada CLI | teste prático | spike J5 |
| V05 | suporte a AppContainer no alvo de usuário | experimento | decisão de perfil padrão |
| V06 | custo real por tarefa nos provedores escolhidos | medição | teto por tarefa |
| V07 | disponibilidade de `dz23-subagents-universal-mcp`, `arena`, `smart-web-search` | consulta | decisão de reuso |

---

## 4. O que um bloqueio **não** autoriza

1. Simular funcionalidade e apresentar como pronta.
2. Medir o concorrente "por estimativa" e chamar de vitória.
3. Contornar licenciamento, cota ou termo de uso.
4. Declarar 10/10 com item bloqueado contabilizado como PASS.

---

## 5. Estado consolidado

```
BLOQUEADO ......... D01, D02 (auditoria dinâmica do Nexus)
PENDENTE .......... D03, D05, D08, D09, D10
A VERIFICAR F0 .... D04, D11, D12, V01..V07
CONDICIONAL ....... D06, D07
```

Nada em `BLOQUEADO` impede o desenvolvimento do ARGON. Impede apenas **alegações que
dependam de medir o Nexus** — e essas ficam registradas como `NOT_VERIFIED`, não como
derrota nem como vitória.
