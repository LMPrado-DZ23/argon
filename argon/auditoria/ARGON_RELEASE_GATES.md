# ARGON — GATES DE RELEASE

Seis estados. Nenhum é rótulo decorativo: cada um tem checklist **binário** e evidência
obrigatória. Item condicional não conta. Item bloqueado externamente nunca conta como PASS.

**Dois gates que não podem ser confundidos:**
`ABSOLUTE_TARGETS_VERIFIED` (G5) prova que o produto atinge metas próprias.
`COMPETITIVE_SUPERIORITY_VERIFIED` (G6) prova vantagem **contra concorrente medido**.
Atingir meta absoluta **não** comprova superioridade. Sem linha de base comparável, a
comparação específica é `NOT_VERIFIED` e G6 não fecha.

---

## G1 — PLAN_READY
**Quando:** fim da Fase 0. **Significa:** planejamento coerente, riscos provados, licenças
verificadas. Ainda não há produto.

```
[ ] 14 entregáveis V3 presentes e sem contradição de número (64/32/30)
[ ] ARGON_REQUIREMENTS_TRACEABILITY_MATRIX.csv com 96 linhas (64 F + 32 S)
[ ] 6 spikes executados com log: preview, jail, checkpoint+journal, isolamento real,
    protocolo de CLI, harness de benchmark
[ ] 5 ADRs: arquitetura de processos, isolamento e perfis, contrato de runtime,
    preview multi-serviço, modelo de dados/estado
[ ] licenças dos 18 repositórios auditados; NO-license e restritivos marcados
[ ] dependências externas com impacto e alternativa documentados
[ ] ameaças T1..T24 com teste desenhado (não necessariamente implementado)
[ ] metas de tamanho/desempenho marcadas como provisórias até medir
```

## G2 — IMPLEMENTATION_READY
**Quando:** fim da F2. **Significa:** o coração funciona — broker e agente comprovados.

```
[ ] criar, importar, abrir e remover projeto funcionando
[ ] 100% dos métodos RPC com schema zod e capability declarada
[ ] broker com fs/busca/exec + checkpoints + journal
[ ] 4 modos (chat/plan/build/review) aplicados no dispatcher, provados por teste
[ ] 2 famílias de runtime funcionando (1 API + 1 CLI por protocolo, não PTY)
[ ] 20 tarefas de referência executadas; taxa de sucesso registrada
[ ] 0 escape na suíte de path (traversal, symlink, junction, TOCTOU)
[ ] cancelamento no meio da escrita não corrompe arquivo (teste com kill)
[ ] custo por tarefa medido e exibido
[ ] T1..T4, T11, T13 com teste verde
```

## G3 — STAGING_READY
**Quando:** fim da F9. **Significa:** o produto constrói app real, full-stack, com backend e
preview de verdade — em ambiente de staging.

```
[ ] PREVIEW_ENGINE_V3 AC-01..AC-14 atendidos
[ ] 20 frameworks com matriz de homologação preenchida (não presumida)
[ ] edição visual: 8 operações em Vite e Next com diff correto
[ ] checkpoints/time-travel: 5 tarefas revertidas byte-a-byte
[ ] kill -9 sem corrupção; goal retomado do checkpoint
[ ] git + github + worktree: publicar, conflitar, paralelizar
[ ] 30 alvos de inferência declarados; 4 famílias testadas na mesma tarefa
[ ] fallback com reconciliação testado (falha simulada no meio da escrita)
[ ] 26 capacidades Supabase: migration com rollback, usuário, storage, functions, secrets
[ ] anexos, voz, skills, MCP externo funcionando
[ ] isolamento: perfis PARANOID/BALANCED/PERMISSIVE com degradação declarada
[ ] T5..T10, T12, T14..T18 com teste verde
```

## G4 — RELEASE_READY
**Quando:** fim da F12. **Significa:** instalável, assinado, homologado em máquina limpa,
com benchmark e documentação.

```
[ ] 64/64 de paridade em PASS comprovado
[ ] 32/32 de superioridade com evidência (não basta implementado)
[ ] E2E dos 12 fluxos críticos verde em Windows; macOS verde no escopo suportado
[ ] instalador assinado; update verificado ponta a ponta; rollback de versão ensaiado
[ ] homologação em máquina limpa sem Node/Git/py instalados
[ ] SBOM + NOTICE gerados no build; falha o build se faltar
[ ] WCAG 2.2 AA: 0 violação séria/crítica; teclado e leitor de tela testados
[ ] T19..T24 com teste verde
[ ] metas de desempenho medidas e registradas (ou meta ajustada com justificativa)
[ ] 0 falha crítica/alta conhecida aberta no escopo
[ ] nenhuma funcionalidade simulada; nada "demonstração" apresentado como real
[ ] documentação: usuário, admin, arquitetura, contratos, segurança
[ ] bloqueios externos declarados com alternativa utilizável
```

## G5 — ABSOLUTE_TARGETS_VERIFIED
**Quando:** junto com G4. **Significa:** o produto atinge as metas próprias, medidas na
máquina de referência. Não compara com ninguém.

```
[ ] instalador ≤ 260 MB (ou teto revisado com justificativa registrada)
[ ] instalado ≤ 650 MB
[ ] startup ≤ 3,0 s p95 (5 medições)
[ ] RAM ≤ 600 MB com 1 projeto + preview + chat
[ ] primeira prévia ≤ 75 s p95 em projeto novo (Vite)
[ ] save→repaint ≤ 400 ms p95
[ ] diagnóstico de erro de build ≤ 2,5 s
[ ] axe: 0 violação séria/crítica
[ ] 0 escape em T1..T4, T11, T13
[ ] homologação: 0 alvo em PENDING (todos VERIFIED/PARTIAL/UNSUPPORTED/BLOCKED)
[ ] 20 frameworks com homologação preenchida
[ ] 95%+ dos requisitos F-* e S-* com teste executado
```

## G6 — COMPETITIVE_SUPERIORITY_VERIFIED
**Quando:** após G5, com benchmark completo. **Significa:** superioridade medida, não alegada.

```
[ ] PR-01..PR-08 executados com protocolo e artefatos
[ ] mediana melhor em ≥20% em pelo menos 6 das 8 métricas centrais
[ ] p95 não pior que 10% em nenhuma métrica central
[ ] n ≥ 5 por tarefa; dispersão reportada
[ ] produto e modelo reportados separadamente
[ ] concorrente não medido consta como NOT_VERIFIED (nunca como derrota)
[ ] linha de base do Nexus medida (ou declaração de que a auditoria dinâmica segue
    bloqueada e que a comparação é apenas contra metas absolutas)
[ ] relatório assinado com data, hardware, versões, custos
```

> **Bloqueio externo não impede o produto.** A ausência de VM/licença do Nexus bloqueia
> apenas G6. G1..G5 seguem normalmente. Nunca contabilizar G6 como fechado por analogia.

---

## Regras transversais

1. **Evidência ou não aconteceu.** Cada check aponta para arquivo/linha de saída real.
2. **Bloqueio externo ≠ falha.** Vira `BLOCKED` com alternativa; não conta como PASS.
3. **Regressão bloqueia gate.** Item que passou e quebrou depois volta para FAIL.
4. **Não reduzir controle para passar.** Desabilitar teste, baixar padrão de segurança ou
   usar mock de integração real invalida o gate inteiro.
5. **Simulação de execução** do Goal (dry-run) é obrigatória antes de declarar PLAN_READY,
   e deve apontar dependências circulares e caminho crítico.
