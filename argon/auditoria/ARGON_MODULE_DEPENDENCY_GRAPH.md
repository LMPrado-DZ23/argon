# ARGON — GRAFO DE DEPENDÊNCIAS (V3.2.1)

**Módulos:** 50 · **Arestas:** 87 · **Ciclos:** 0 · **Violações de fase:** 0

## Tipos de dependência

| Tipo | Significado | Regra |
|---|---|---|
| `impl` | precisa da implementação do outro módulo | fase(dep) ≤ fase(módulo) |
| `contrato` | precisa apenas da interface pública (pacote de contrato) | pode ser antecipada |
| `opcional` | melhora se existir; funciona sem | nunca no caminho crítico |
| `homologacao` | exige o outro homologado | só em F10+ |

## Ordem topológica (dependências primeiro)

```
M06 → M07 → M23 → M08 → M01 → M02 → M04 → M03 → M05 → M09 → M17 → M11 → M24 → M26 → M25 → M22 → M10 → M12 → M13 → M14 → M15 → M16 → M33 → M35 → M45 → M18 → M19 → M20 → M21 → M28 → M29 → M27 → M31 → M30 → M32 → M34 → M36 → M37 → M38 → M40 → M39 → M41 → M42 → M43 → M44 → M46 → M47 → M48 → M49 → M50
```

## Caminho crítico (grafo de fases)

```
F0 → F1 → F2 → F7 → F8 → F12
```

- mínimo **130** dev-dias · máximo **174** dev-dias

## Fases (dependências)

- **F0** (10–14 dd) ← —
- **F1** (14–18 dd) ← F0
- **F2** (30–40 dd) ← F1
- **F3** (25–35 dd) ← F2
- **F4** (20–26 dd) ← F3
- **F5** (16–22 dd) ← F2
- **F6** (18–24 dd) ← F1
- **F7** (24–32 dd) ← F2
- **F8** (30–40 dd) ← F7
- **F9** (18–24 dd) ← F2
- **F10** (24–32 dd) ← F3, F6
- **F11** (20–26 dd) ← F5
- **F12** (22–30 dd) ← F8, F9, F10, F11

## Arestas

| Módulo | Nome | Depende de | Fase |
|---|---|---|---|
| M01 | electron-main | M06 (impl), M07 (impl), M08 (impl) | F1 |
| M02 | preload-bridge | M06 (impl) | F1 |
| M03 | renderer-shell | M02 (impl), M04 (impl) | F1 |
| M04 | design-system | — | F1 |
| M05 | admin-web | M07 (impl) | F12 |
| M06 | rpc-contract | — | F1 |
| M07 | state-store | M06 (impl) | F1 |
| M08 | project-store | M06 (impl), M07 (impl), M23 (impl) | F1 |
| M09 | config-settings | M06 (impl), M07 (impl) | F1 |
| M10 | agent-supervisor | M06 (impl), M11 (impl), M06 (contrato), M22 (impl) | F2 |
| M11 | runtime-anthropic | M06 (impl), M17 (impl) | F2 |
| M12 | runtime-openai | M06 (impl), M17 (impl) | F7 |
| M13 | runtime-cli | M06 (impl), M24 (impl) | F7 |
| M14 | runtime-local | M06 (impl) | F7 |
| M15 | provider-catalog | M06 (impl) | F7 |
| M16 | auth-oauth | M06 (impl), M17 (impl) | F6 |
| M17 | credential-vault | M06 (impl) | F2 |
| M18 | orchestration | M10 (impl), M35 (impl), M45 (impl) | F11 |
| M19 | mcp-host | M06 (impl), M22 (impl) | F9 |
| M20 | skills-engine | M06 (impl), M23 (impl) | F9 |
| M21 | memory-store | M07 (impl) | F11 |
| M22 | tool-broker | M06 (impl), M23 (impl), M24 (impl), M26 (impl), M25 (contrato) | F2 |
| M23 | path-jail | — | F0 |
| M24 | process-sandbox | M23 (impl) | F2 |
| M25 | egress-guard | — | F3 |
| M26 | approval-policy | M06 (impl), M07 (impl) | F2 |
| M27 | preview-supervisor | M24 (impl), M28 (impl), M29 (contrato) | F2 |
| M28 | preview-probe | M24 (impl) | F2 |
| M29 | diagnostics | M06 (impl) | F3 |
| M30 | element-mapper | M22 (impl), M27 (impl), M31 (impl) | F4 |
| M31 | code-editor | M02 (impl), M04 (impl) | F4 |
| M32 | terminal | M02 (impl), M24 (impl) | F3 |
| M33 | checkpoints | M07 (impl), M23 (impl) | F2 |
| M34 | history-timetravel | M33 (impl), M31 (impl) | F5 |
| M35 | git-service | M24 (impl), M33 (impl) | F6 |
| M36 | github-client | M16 (impl), M35 (impl) | F6 |
| M37 | backends-supabase | M16 (impl), M17 (impl), M26 (impl) | F8 |
| M38 | backends-adapters | M17 (impl), M26 (impl) | F8 |
| M39 | deploy-service | M24 (impl), M35 (impl), M40 (impl) | F10 |
| M40 | test-runner | M27 (impl), M29 (impl) | F10 |
| M41 | benchmark-harness | — | F0 |
| M42 | telemetry | M07 (impl) | F2 |
| M43 | updater | M01 (impl), M06 (impl), M17 (impl) | F12 |
| M44 | installer-branding | M04 (impl) | F12 |
| M45 | goal-engine | M07 (impl), M33 (impl) | F5 |
| M46 | docs-assets | — | F1 |
| M47 | panel | — | P |
| M48 | security-suite | M23 (impl), M24 (impl), M25 (impl) | F3 |
| M49 | voice | M24 (impl) | F9 |
| M50 | attachments | M22 (impl), M23 (impl) | F9 |
