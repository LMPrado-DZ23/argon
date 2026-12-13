# Revisão independente — prontidão de publicação dos candidatos F0

Data: 2026-12-13  
Escopo: somente leitura; nenhum arquivo foi alterado pelo revisor; nenhum push, merge ou rebase foi executado.

## Veredito

**BLOCKED / NOT_READY**.

## Evidência verificada

- Os worktrees candidatos estão limpos.
- A branch de fechamento está em `argon/f0-continuation@8fdb843`.
- Os JSONs de F0/G1 foram parseados e `git diff --check` passou.
- A documentação mantém G1 como `BLOCKED / NOT_READY`.
- O `npm run lint` e o `npm run security:audit` atuais do candidato F0.2 passam localmente; a correção de CommonJS está em `spikes/f0-02-electron/preload.cjs`.
- O candidato de remoção atualiza as dependências vulneráveis e o audit local passa.

## Bloqueadores

1. Os PRs remotos #15, #16 e #17 continuam com `verify` em `FAILURE`.
2. Os HEADs publicados (`b138491`, `b440dba`, `a069633`) não correspondem aos candidatos locais corrigidos (`8fdb843`, `830686e`, `c376b76`).
3. O PR #17 ainda aponta para a branch antiga `argon/f0-04-sqlite`, enquanto a consolidação usa `argon/f0-04-checkpoint-journal@c376b76`.
4. F0.1 ainda precisa das provas runtime; F0.2–F0.8 ainda têm critérios `NOT_TESTED`/`NOT_VERIFIED` explícitos.
5. A política vigente não autoriza push; publicação somente após autorização adicional e CI remoto verde.

## Comandos da revisão

`git worktree list --porcelain`; `git status --short --branch`; `git branch -vv`; `git ls-remote`; `gh pr view 15/16/17 --json ...`; parse dos JSONs F0/G1; `git diff --check`.

## Próximo passo

Solicitar autorização pontual para publicar os candidatos corrigidos; depois aguardar o CI remoto e manter G1 fechado até todas as lacunas serem resolvidas ou aceitas explicitamente.
