# EVIDÊNCIAS — como registrar

Uma evidência por item concluído. Sem isto, o item não é `PASS`.

## Formato do arquivo

`<id-do-item>.json` (ex.: `F0-03.json`, `S05.json`, `F-PRV-01.json`)

```json
{
  "item": "F0-03",
  "titulo": "Spike path jail",
  "status": "PASS",
  "data": "2026-01-14T18:22:05-03:00",
  "comando": "pnpm test packages/broker -- jail",
  "exit_code": 0,
  "saida": "30 passed, 0 failed",
  "artefatos": ["packages/broker/test/jail.spec.ts"],
  "nao_provado": ["symlink encadeado em volume de rede"],
  "autor": "self-verified"
}
```

## Regras

1. `saida` é a saída real, não resumo. Recorte se for longa, mas não reescreva.
2. `status` do item: `PASS`, `FAIL`, `PARTIAL` ou `BLOCKED`. `PARTIAL` não fecha gate.
3. `nao_provado` é obrigatório — é o que impede a evidência de virar propaganda.
4. `autor`: `self-verified` (executor) ou `owner-signed-off` (quem pediu). Release exige o segundo.
5. Nunca colar token, senha, chave ou dado pessoal. Se a saída contiver, redija antes de salvar.

O painel lê estes arquivos: enquanto não existir evidência, o requisito aparece `PENDING`.
