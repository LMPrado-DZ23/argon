# ARGON — POLÍTICA DE ORQUESTRAÇÃO MULTIAGENTE (DZ23)

**Versão:** 1.0 · 2026-12-10 · Vale a partir de F0 (após autorização).
**Princípio:** quem implementa não é quem aprova. Revisão independente é requisito de
gate, não cortesia.

---

## 1. Papéis

| Papel | Responsabilidade | Não faz |
|---|---|---|
| **Orquestrador** | define fatia, contrato de interface, ordem, baseline de escopo; consolida | não implementa a fatia que aprovou |
| **Arquiteto** | ADRs, contratos RPC/tool/runtime, limites de módulo | não aprova o próprio ADR sozinho |
| **Implementador frontend** | renderer, design system, acessibilidade | não aprova UI que escreveu |
| **Implementador backend** | main, broker, state, git, backends | não aprova broker que escreveu |
| **Implementador banco** | schema, migrations, índices, backfills | não aprova migration que escreveu |
| **Segurança** | threat model, jail, egress, credenciais, testes de vazamento | — |
| **DevOps** | build, assinatura, updater, deploy, rollback | não aprova seu próprio pipeline |
| **QA** | E2E, testes gerados, regressão, evidência | não conserta o que testou |
| **Performance** | budget, medição, profiling | — |
| **UI/UX** | fluxos, estados, contraste, microcopy | — |
| **Revisor independente** | revisão adversarial da fatia e do gate | **não** pode ser o autor |

Um agente pode acumular papéis em fase inicial, **exceto** o par implementador/revisor
independente na mesma fatia.

---

## 2. Contrato de delegação (obrigatório por fatia)

```
Objetivo | Escopo e não-objetivos | Evidências de entrada | Saída esperada e formato |
Dados permitidos | Critério de aceite | Riscos | Responsável pela decisão
```

Sem esse bloco, a fatia não começa. O receptor registra o que recebeu.

---

## 3. Independência de revisão

1. **Autoria ≠ aprovação.** O autor não assina o gate do próprio trabalho.
2. **Revisão independente** é obrigatória em G1..G5 e em qualquer mudança de:
   segurança, isolamento, credenciais, permissões, migração de dados, licenciamento,
   arquitetura, custo, ou funcionalidade obrigatória.
3. **Revisão cruzada entre provedores** quando houver mais de um disponível: o segundo
   revisor usa provedor/modelo diferente do autor. Se não houver, registrar
   `single_provider_review` com justificativa.
4. **Revisor não corrige** o trabalho: aponta achados. Correção volta ao autor.
5. **Sem consenso inventado.** Divergência é registrada com as duas posições e quem
   decide (orquestrador ou proprietário, conforme o caso).

---

## 4. Classificação de achados

| Nível | Significado | Efeito |
|---|---|---|
| **Bloqueador** | quebra requisito, segurança ou dado | impede merge e gate |
| **Obrigatório** | desvio de contrato/aceite | corrige antes do gate |
| **Observação** | melhoria, não bloqueia | entra no backlog |

Cada achado traz: cenário concreto, evidência (arquivo:linha, comando, saída) e correção
proposta.

---

## 5. Registro obrigatório por tarefa

```json
{
  "item": "F3-04",
  "implementou": ["backend"],
  "revisou": ["revisor-independente"],
  "testou": ["qa"],
  "provedor_implementacao": "anthropic/claude-sonnet",
  "provedor_revisao": "openai/gpt-5",
  "testes": ["pnpm test packages/sandbox -- egress"],
  "resultado": "PASS",
  "problemas_encontrados": ["T8: 1 bypass em 127.0.0.1:6379 corrigido"],
  "commit": "abc1234",
  "evidencia": "docs/goal/evidence/F3-04.json"
}
```

Sem `implementou`, `revisou` e `testou` distintos e registrados, o item não fecha.

---

## 6. Revisão por gate

| Gate | Revisores mínimos | Foco |
|---|---|---|
| G1 PLAN_READY | arquiteto + revisor independente | ADRs, spikes, riscos provados |
| G2 IMPLEMENTATION_READY | revisor independente + segurança | broker, modos, MV-1 |
| G3 STAGING_READY | QA + segurança + revisor | preview, frameworks, backend |
| G4 RELEASE_READY | revisor + QA + DevOps | instalador, E2E, WCAG, SBOM |
| G5 ABSOLUTE_TARGETS | performance + revisor | metas medidas |
| G6 COMPETITIVE | revisor + proprietário | benchmark comparável |

Achado Bloqueador em gate = gate não fecha. Sem exceção por prazo.

---

## 7. Paralisia e escalonamento

- Bloqueio localizado não para a orquestração: segue a fatia independente.
- Duas revisões discordantes: orquestrador decide com evidência; se for decisão de
  produto/dinheiro/legal, sobe ao proprietário.
- Falha repetida 3× na mesma causa raiz: muda a abordagem, registra ADR.
- Nunca "resolver" divergência rebaixando o critério de aceite.

---

## 8. Anti-padrões proibidos

1. Autor revisando a si mesmo e marcando PASS.
2. "Revisão" que só lê o diff superficialmente e aprova sem rodar o teste.
3. Consenso fabricado (um agente citado como revisor sem ter sido acionado).
4. Dividir tarefa para parecer que o escopo não cresceu.
5. Fechar gate com item `NOT_VERIFIED` contado como `PASS`.
6. Usar subagente para contornar limite financeiro ou de permissão.
