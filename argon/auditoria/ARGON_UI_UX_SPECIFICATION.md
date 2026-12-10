# ARGON — ESPECIFICAÇÃO DE UI/UX

**Invariante:** chat à esquerda ~30%, preview real à direita ~70%, painéis redimensionáveis.
O produto não é IDE convencional e não é chat com preview decorativo. A pessoa constrói um
sistema completo conversando e vendo o resultado.

**Regra dura:** nenhum botão simula. Ação não implementada aparece desabilitada com motivo
curto ("disponível na F10"). Sucesso falso é o pior defeito possível neste produto.

---

## 1. Estrutura

```
┌────────────────────────────────────────────────────────────────────────────┐
│ topo: [projeto ▾]  [perfil de isolamento: BALANCED]  [modelo ▾]  [⚙︎] [👤] │
├───────────────────────────────┬────────────────────────────────────────────┤
│ ESQUERDA 30% (min 320px)      │ DIREITA 70% (min 480px)                    │
│ ┌───────────────────────────┐ │ ┌────────────────────────────────────────┐ │
│ │ abas: Conversa │ Tarefas  │ │ │ barra: rota ▾ · ⟲ · ⬅ · ⛶ · 📱🖥️ · ⋯ │ │
│ │       │ Histórico        │ │ ├────────────────────────────────────────┤ │
│ ├───────────────────────────┤ │ │                                        │ │
│ │ thread (markdown, tool     │ │ │  preview real (WebContentsView)        │ │
│ │ calls colapsados, diff     │ │ │  ou painel inferior maximizado         │ │
│ │ inline, aprovações)        │ │ │                                        │ │
│ ├───────────────────────────┤ │ └────────────────────────────────────────┘ │
│ │ composer:                 │ │ ┌────────────────────────────────────────┐ │
│ │ [modelo ▾] [anexo] [voz]  │ │ │ painéis: Código │ Banco │ Terminal │  │ │
│ │ [modo: Conversar ▾]  [▶]  │ │ │ Logs │ Git │ Testes │ Segurança │ Deploy│ │
│ └───────────────────────────┘ │ └────────────────────────────────────────┘ │
├───────────────────────────────┴────────────────────────────────────────────┤
│ trilho: Projetos · Checkpoints · Skills · Conexões · Publicação            │
└────────────────────────────────────────────────────────────────────────────┘
```

### Princípios de layout
- Divisória arrastável com snap (30/70, 40/60, 50/50) e persistência por projeto.
- Painel inferior abre só quando pedido (aba), altura arrastável, fecha com `Esc`.
- Trilho recolhe abaixo de 1100px; vira gaveta abaixo de 900px.
- Preview sempre visível quando há tarefa rodando: é o feedback principal.

---

## 2. Seletor de IA (dentro do chat, não em modal)

Dropdown agrupado por camada, com selo de autenticação e custo:

```
RUNTIMES DELEGADOS   Claude Code ● conectado · Codex ○ não conectado · Gemini CLI ○
APIs                 Anthropic · OpenAI · Gemini · DeepSeek · OpenRouter · Groq ...
CLOUD                Azure OpenAI · Bedrock · Vertex
LOCAL                Ollama (18 modelos) · LM Studio · llama.cpp
PERSONALIZADO        + adicionar endpoint
```

Cada item mostra: modelo, contexto, custo estimado por 1k tokens, "tool calling: nativo/
parcial/nenhum". Item sem tool calling avisa: "conversa apenas; não edita arquivos".

---

## 3. Estados de interface (18)

| Estado | Onde | Comportamento |
|---|---|---|
| Empty (primeiro uso) | direita | projeto-exemplo + 3 ações ("criar", "importar", "ver exemplo") |
| Onboarding (3 passos) | modal | conectar IA → criar projeto → primeira prévia; pulável |
| Carregando projeto | direita | skeleton + progresso real (não spinner infinito) |
| Projeto sem dependências | direita | botão "instalar" com estimativa de tempo e tamanho |
| Preview iniciando | direita | log ao vivo do dev server (últimas 5 linhas) |
| Preview pronto | direita | view |
| Erro de compilação | direita | overlay com arquivo:linha + "corrigir com IA" |
| Erro de runtime | direita | overlay + stack + "investigar" |
| Erro de rede (HTTP) | painel | código, URL, tempo, "tentar de novo" |
| Serviço caído | direita | "reiniciar serviço" + diagnóstico |
| Tarefa em streaming | esquerda | texto parcial + tool calls em tempo real |
| Aprovação pendente | esquerda (inline) | diff + [aprovar] [recusar] [ver arquivo] |
| Tarefa falhou | esquerda | erro real + "retomar do checkpoint" |
| Fila pausada | composer | pílula com contagem e "retomar" |
| Licença/quota | modal | o que aconteceu, o que fazer, link autorizado |
| Offline | topo | badge; modelo local sugerido |
| Atualização pronta | topo | "reiniciar para atualizar" |
| Modo demo | topo | **faixa permanente** "demonstração — sem efeitos reais" |

---

## 4. Interação

### Atalhos (20+)
```
Ctrl+K       paleta de comandos
Ctrl+Enter   enviar
Ctrl+.       parar tarefa
Ctrl+W       fechar aba/painel (ignora se modal aberto)
Esc          fechar painel/modal
Ctrl+1..9    alternar painel inferior
Ctrl+Shift+P preview: reiniciar
Ctrl+Shift+G git: revisar
Ctrl+Shift+D deploy: pré-flight
Ctrl+Shift+T testes: rodar
Ctrl+Shift+S segurança: escanear
Ctrl+Shift+R checkpoints: linha do tempo
F11          tela cheia
Ctrl+±       zoom do preview
Ctrl+0       resetar zoom
```

### Seleção visual
1 modo "selecionar elemento" no canvas; hover destaca; clique seleciona.
2 painel flutuante mostra: tag, componente provável, arquivo:linha, estilos principais.
3 ações rápidas: texto, cor, espaçamento, tipografia, imagem, "pedir à IA".
4 toda alteração passa pelo broker (checkpoint + diff); preview recarrega.
5 repetição detectada → lista de ocorrências com "só este" / "todos".

---

## 5. Acessibilidade (WCAG 2.2 AA)

- Foco visível em 100% dos controles; ordem de tabulação lógica; sem armadilha de foco.
- Contraste ≥ 4,5:1 (texto) e ≥ 3:1 (UI); verificado por axe em CI.
- Áreas de clique ≥ 24×24px; alvos de arraste com alternativa por teclado.
- `prefers-reduced-motion` respeitado (streaming sem animação; diffs sem slide).
- Leitores de tela: landmarks, `aria-live` para streaming e status, rótulos em ícones.
- Preview: contraste do overlay de seleção independente do tema do app do usuário.
- Nenhum conteúdo essencial só por cor.

---

## 6. Identidade visual

- Marca **Argon**, símbolo próprio. A referência aprovada pelo proprietário orienta
  direção (paleta, peso, geometria), não é copiada.
- Paleta base: grafite neutro + acento único (a definir no design system), estados com
  semântica consistente (sucesso/erro/aviso/info) em todos os temas.
- Tipografia: uma família UI + uma monoespaçada para código.
- 3 temas: claro, escuro, alto contraste — todos com os mesmos tokens semânticos.
- Sem "cara de IA": nada de gradiente roxo genérico, robô, brilho, partículas.

---

## 7. i18n

- pt-BR padrão, en-US suportado desde a F1.
- Chaves por namespace (`chat.*`, `preview.*`, `git.*`); nenhuma string solta no código.
- Números, datas e moeda via `Intl` com locale do usuário.
- Mensagens de erro: código estável + texto traduzido + detalhe técnico colapsado.

---

## 8. O que a UI nunca faz

| Proibido | Por quê |
|---|---|
| Mostrar "concluído" sem teste executado | quebra a confiança no produto |
| Esconder erro atrás de toast | erro precisa de contexto e ação |
| Botão sem efeito | é simulação |
| Modal para decisão técnica rotineira | interrompe o fluxo sem ganho |
| Pedir aprovação de recuperação reversível | o usuário não é operador |
| Trocar de modelo silenciosamente | custo e comportamento mudam |
| Prometer rollback de ação irreversível | mentira estrutural |
