# CHECKPOINTS — como registrar

Um checkpoint por item, gravado ao final de cada fatia. É o que permite retomar sem
reler a conversa.

## Formato

`<id-do-item>.json` (ex.: `F0-01.json`)

```json
{
  "fase": "F0",
  "item": "F0-01",
  "status": "PASS",
  "data": "2026-01-14T18:22:05-03:00",
  "objetivo": "escrever os 5 ADRs de fundação",
  "feito": "ADR-001..ADR-005 escritos e linkados em DECISIONS.md",
  "evidencia": "docs/goal/evidence/F0-01.json",
  "isolamento": {
    "processo": "n/a",
    "filesystem": "n/a",
    "rede": "n/a",
    "credencial": "n/a",
    "perfil": "n/a"
  },
  "nao_provado": [],
  "riscos": [],
  "decisoes": [],
  "bloqueios": [],
  "proximo": "F0-02"
}
```

## Regras

1. Checkpoint sem `evidencia` válida é recusado.
2. O bloco `isolamento` é obrigatório em item de segurança (F0-03, F0-05, F3-02, F3-04).
3. `nao_provado` e `bloqueios` nunca ficam vazios por conveniência: se está vazio, é porque
   foi verificado.
4. Ao retomar, o executor lê o último checkpoint e o `NEXT_ACTION.md` — não recomeça a fase.
5. O painel mostra o estado a partir daqui; não edite o HTML do painel.
