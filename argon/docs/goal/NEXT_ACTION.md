# PROXIMA ACAO

item: F0.2–F0.8 / retomada técnica autorizada (produto removido)
titulo: Preparar ambiente gratuito e resolver provas técnicas pendentes pela causa raiz
estado_anterior: G1 NOT_READY; revisão independente final encontrou inconsistência documental G1-001..003; F0 continua em implementação técnica controlada
evidencias: argon/docs/goal/evidence/AUTHORIZATION-CONTINUITY-2026-12-13.md, argon/docs/goal/evidence/F0-G1-INDEPENDENT-REVIEW-FINAL-2026-12-13.md, argon/docs/goal/evidence/F0-REMOTE-CI-GREEN-CURRENT-2026-12-13.jsonl, argon/docs/goal/evidence/F0-01.json, argon/docs/goal/evidence/F0-02.json, argon/docs/goal/evidence/F0-03.json, argon/docs/goal/evidence/F0-04.json, argon/docs/goal/evidence/F0-05.json, argon/docs/goal/evidence/F0-06.json, argon/docs/goal/evidence/F0-07.json, argon/docs/goal/evidence/F0-08.json
criterio: cada fatia técnica tem Definition of Ready, implementação mínima, comando real, saída salva, checkpoint atualizado e revisão independente antes de promoção de estado; rotas legadas de execução/install já removidas no commit 7f70576
limite: R$ 0; dependências gratuitas locais permitidas; F0 até G1; F1 exige autorização adicional; sem produção, credencial de terceiros ou operação destrutiva; push/merge somente com autorização adicional e CI remoto verde
proximo: PR15 908d012, PR16 b8626fe e PR17 11a4da9 estão abertos/draft, com CI remoto verde nos runs 49201990934, 49167922163 e 49195912569; PR15 também tem npm run check local PASS (271 testes + 131 roadmap + 8 MJS + build), sem E2E. Sem merge. G1 permanece NOT_READY. Próxima ação técnica: resolver provas F0.1–F0.8 ainda PARTIAL/NOT_TESTED, começando pelos gaps executáveis de F0.5/F0.6. F0.3, F0.5, F0.6, F0.7 e F0.8 continuam locais e não publicados. Não iniciar F1 nem fazer merge.
