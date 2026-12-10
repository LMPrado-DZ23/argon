# ARGON — MATRIZ DE AUTENTICAÇÃO V3.0

Substitui `ARGON_PROVIDER_AUTH_MATRIX.md` (V2). A capacidade de cada alvo está em
`ARGON_PROVIDER_CAPABILITY_MATRIX.csv` (P01..P30). Aqui está **como se autentica** e
**o que é permitido**.

---

## 1. Princípios (não negociáveis)

1. **Autenticação oficial do próprio runtime.** Se o CLI oficial sabe autenticar, o ARGON
   delega a ele e usa a sessão que o usuário já tem. Não imita login.
2. **Nunca ler credencial de outro aplicativo.** Proibido abrir `~/.claude/.credentials.json`,
   `~/.codex/auth.json`, keyring de terceiros, cookies de navegador. Teste automatizado
   falha o build se um padrão desses aparecer no código.
3. **Nunca migrar silenciosamente de assinatura para API faturada.** Se a sessão de
   assinatura cai, o ARGON para e explica; não troca por chave paga sem consentimento.
4. **Nunca contornar cota.** Sem rotação de conta, sem token farming, sem proxy que
   esconde origem.
5. **Credencial não entra no prompt, no log, no histórico nem no preview.**
6. **Limitação de fornecedor não derruba a arquitetura.** Registra-se a limitação
   específica e oferece-se alternativa autorizada.
7. **PTY é fallback.** Preferência: protocolo estruturado/app-server → SDK → HTTP → PTY →
   automação de UI (só para uso interno de teste).

---

## 2. As quatro camadas

```
L1 API direta        ARGON → HTTPS → provedor (chave do usuário/empresa)
L2 Runtime delegado  ARGON → protocolo oficial do CLI → sessão do próprio CLI
L3 Endpoint compatível ARGON → baseURL+chave → gateway/self-hosted
L4 Plugin            ARGON → manifesto declarativo → provedor do usuário
```

---

## 3. Fluxos de login oficial (o que o ARGON pode oferecer na UI)

| Runtime | O que o usuário faz | O que o ARGON faz | O que o ARGON **não** faz | Verificação |
|---|---|---|---|---|
| **Claude Code** | instala e faz login no CLI (ou informa API key) | detecta instalação, inicia o CLI, conversa por protocolo | ler arquivo de credencial, extrair token | `[A_VERIFICAR_F0]` |
| **Codex CLI** | login ChatGPT no CLI ou API key | idem, com app-server/protocolo | reaproveitar sessão fora do CLI | `[A_VERIFICAR_F0]` |
| **Gemini CLI** | login Google ou API key | idem | ler oauth store do Google | `[A_VERIFICAR_F0]` |
| **OpenCode** | conecta provedores no próprio CLI | idem | ler store interno | `[A_VERIFICAR_F0]` |
| **APIs (P06..P27)** | cola a chave ou escolhe credencial cloud | guarda no cofre do SO, injeta só no processo da chamada | logar a chave, mandar para o modelo | `[VERIFICADO]` para o padrão |
| **Locais (P11,P22,P23)** | aponta URL | conecta sem chave | exigir conta | `[VERIFICADO]` |
| **Custom (P28..P30)** | informa baseURL + headers | valida TLS, testa conexão | aceitar http:// público | `[VERIFICADO]` para a classe |

Regra de UX: o botão "Conectar" só aparece se o mecanismo oficial existir. Se não existir,
o cartão mostra "não suportado" com o motivo e a alternativa.

---

## 4. Credenciais cloud e corporativas

| Provedor | Método | Nota |
|---|---|---|
| Azure OpenAI | API key **ou** identidade gerenciada (Azure CLI/DefaultAzureCredential) | deployment name por modelo; endpoint por recurso |
| AWS Bedrock | credencial AWS / perfil / role assumida | SigV4; região obrigatória |
| Google Vertex AI | service account / ADC | projeto e região obrigatórios |
| Endpoints corporativos | header customizado + mTLS quando exigido | nunca desabilitar verificação TLS |

Credencial cloud é escopo `projeto` por padrão; `global` só com ação explícita do usuário.

---

## 5. Regras por camada de risco

| Situação | Regra |
|---|---|
| Assinatura do usuário (CLI delegado) | usar só via CLI; nunca copiar identidade para outra origem |
| API faturada do usuário | cofre + custo exibido antes de tarefas caras |
| Conta da Argon (se existir) | só com autorização de gasto; nunca fallback silencioso |
| Modelo local | sem chave; ainda assim entra no orçamento de tempo |
| Provedor com política restritiva | declarar no cartão do provedor; oferecer alternativa |
| Sessão expira no meio da tarefa | falhar com `AUTH_EXPIRED`; checkpoint preservado; retomar após reautenticar |

---

## 6. Roteamento com fallback (correção C4)

```
falha de provedor durante tarefa COM escrita:
  1 journal + checkpoint identificam o parcial
  2 reconciliação valida diff (nada fora do esperado)
  3 se a política autoriza o alternativo e o custo está no orçamento → continua
  4 se não autoriza → PARA com BLOCKED e propõe alternativa
falha SEM escrita: fallback livre (nada a reconciliar)
falha por cota: não insiste; oferece reduzir escopo, modelo local ou upgrade
```

Proibido: trocar modelo no meio de uma tarefa destrutiva sem reconciliação explícita.

---

## 7. Verificações obrigatórias antes de implementar (F0)

```
[ ] comando headless e formato de evento de cada um dos 4 CLIs + como cancelar
[ ] existe app-server/protocolo estável? versão mínima? (Codex e Claude Code)
[ ] termos de uso: automação por terceiros, redistribuição do binário do SDK
[ ] comportamento quando a sessão expira no meio do stream
[ ] se o CLI aceita tool restriction (equivalente ao broker) ou se roda livre
[ ] limites de taxa reais por plano (documentar, não descobrir em produção)
[ ] política de dados de cada provedor (treino, retenção) para o card do provedor
```

Cada item gera linha em `auditoria/providers/verificacao.md` com data, versão e saída real.
Nenhum item é respondido por suposição.

---

## 8. Homologação por alvo (correção V3.1)

Testar as **quatro famílias** prova o contrato arquitetural. **Não** prova os 30 alvos.

Cada alvo (P01..P30) precisa dos 12 testes individuais, registrados em
`ARGON_PROVIDER_HOMOLOGATION.csv`:

```
conexão · autenticação · inferência real · streaming · cancelamento · tool calling ·
MCP · retomada · falha de autenticação · limites/cota · tratamento de erro ·
redação de credencial
```

Classificação final (uma só, por alvo):
`VERIFIED` (todos os aplicáveis PASS) · `PARTIAL` (falha documentada ou não suportado) ·
`UNSUPPORTED` (o provedor não oferece) · `BLOCKED` (externo).

`PENDING` **não** é classe final e **não** conta como funcional em gate algum.
Hoje todos os 30 estão `PENDING` — é o ponto de partida honesto, não uma falha.

---

## 9. Diferença prática em relação ao Nexus

| Aspecto | Nexus `[STATIC_CONFIRMED]` | ARGON V3 |
|---|---|---|
| Alvos de inferência | 1 provedor + chave própria | 30 (4 CLI + 1 SDK + 25 endpoints) |
| Autenticação | API key | 4 camadas, incluindo delegação oficial e credencial cloud |
| Gateway obrigatório | sim (default próprio) | não |
| Migração assinatura→API | não ocorre (não havia assinatura) | bloqueada por regra e por teste |
| Fallback | humano decide | automático com reconciliação e orçamento |
| Modelo local | inexistente | primeira classe |
