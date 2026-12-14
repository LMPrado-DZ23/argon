# Revisão independente consolidada F0/G1 — snapshot 2026-12-14

Revisor: Aristotle (agente independente; sem edição de código)
Escopo: F0.1–F0.8, evidências e estado remoto dos PRs autorizados.

## Veredito

`G1 NOT_READY`.

F0.1 está aceita somente no plano documental, com provas runtime ainda pendentes. F0.2–F0.8 permanecem `PARTIAL`. O CI remoto obrigatório dos PRs 15, 16 e 17 está verde, mas CI verde não substitui as provas de risco exigidas pelo Goal Master.

## Achados críticos

- F0.2: fixture Electron/Vite, HMR e Job Object limitados; WebContentsView/CDP/provider/sandbox do produto não provados.
- F0.3: prova nativa limitada ao ambiente disponível; D:, Linux nativo, matriz multiplataforma e writer real não testados.
- F0.4: race de stdout corrigida e 20/20 em ambos os modos; rebuild/ABI, corpus integral ADR-005, power-loss, matriz de filesystem e writer real permanecem pendentes.
- F0.5: limites Docker/loopback/lifecycle são limitados; falha N9 (`process.permission=false`) foi reproduzida no Electron 45.7.0; AppContainer, N8 e runner real permanecem pendentes.
- F0.6: schema, initialize e control probe passaram; streaming, cancelamento ativo, retomada, MCP autenticado e política de ações nativas não foram provados.
- F0.7: benchmark é sintético e in-process; IPC/event bus Electron, RSS multiprocessos, providers e preview real não foram testados.
- F0.8: build/test/lint/typecheck passaram, mas a auditoria de produção mantém 5 vulnerabilidades (0 críticas, 2 altas, 3 moderadas), além de verificações de provider/licença/autenticação pendentes.

## Heads verificados

- PR #15 `argon/f0-continuation`: `bb029ba843d4b45e19a4c21e77fe26824b8f4092` — remoto e local coincidentes; CI verde.
- PR #16 `argon/f0-02-electron`: `b8626feb5304e682f3971591e53a05a6562f52b6` — remoto e local coincidentes; CI verde.
- PR #17 `argon/f0-04-sqlite`: `e678a802a013c385e8b2a77eb661b04b42a5b791` — remoto e local coincidentes; CI verde no run `49191446025`.

## Conclusão operacional

Não iniciar F1, não fazer merge em `argon/dev` e não promover G1. Próxima ação: resolver lacunas técnicas executáveis sem custo, registrar comando e saída, atualizar o checkpoint do item e solicitar nova revisão independente antes de reabrir G1.
