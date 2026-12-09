/**
 * Resumo de docs/punchup-metodologia.md, devolvido por get_punchup_methodology
 * para o treinador (via Claude) ajustar o PunchUp com as mesmas regras do app.
 */
export const PUNCHUP_METHODOLOGY = `PunchUp: boxe em casa sem equipamento (no máximo corda e um halter leve), do Loadup. Sessão: aquecimento (sempre o primeiro bloco) → corda em rounds → shadowboxing em rounds com temas e combos → circuito de core e condicionamento → desaquecimento (sempre o último). Versão curta (~25–28 min): aquecimento de 5 min, 1–2 rounds de corda, 4 rounds de shadow, sem circuito, desaquecimento de 3 min.

Combos: golpes 1 jab, 2 direto, 3 cruzado da frente, 4 cruzado de trás, 5 uppercut da frente, 6 uppercut de trás; sufixo "b" = no corpo ("1-2-3b"). Além do 6, quem define é o treinador (set_extra_punch). Defesas: sl (esquiva para a esquerda), sr (para a direita), d (abaixar), roll (pêndulo), block (bloqueio) e as saídas pivot, step, angle ("sl-2", "1-2-roll-2"); na guarda canhota o app espelha. Nunca halter nos golpes.

Rounds (modelos de round): segmentos de 30–45 s alternando shadow livre, combo, footwork (drill com nome chamado pela voz), defesa e contra, explosão (intensidade 3) e descanso (Tabata). Nenhum round de shadow fica no mesmo estímulo do começo ao fim; a corda troca de ritmo. As chamadas saem da biblioteca do nível (list_punchup_library): peso 4 para os combos do round, 3 para os do tema, 1 para o resto, sem repetir o mesmo combo seguido. Cadência padrão: Iniciante 4–5 s, Intermediário 3–4 s, Avançado 2–3 s (set_punchup_cadence). Aquecimento com mobilidade explícita (tornozelo, quadril, tronco, ombro, punho, pescoço) e desaquecimento com alongamentos por lado. Formatos: 2:00 + 1:00 (Iniciante), 3:00 + 1:00 e depois 0:45 (Intermediário e Avançado), explosão final de 30 s, três explosões de 10 s, sprint 30 s × 6, Tabata 20/10 na corda.

Níveis (6 a 8 sessões cada + prova), uma mudança por vez dentro do nível:
- Iniciante: 4 → 5 rounds de 2:00; descanso 1:00 → 0:45.
- Intermediário: 6 → 7 → 8 rounds de 3:00 (sessão 1 = plano "Boxe em casa"); descanso 0:45 no fim.
- Avançado: 8 rounds de 3:00 com densidade crescente, no máximo 8 rounds nas sessões normais (~70 min); 9 rounds só na prova.
Prova liberada com todas as sessões do nível completas, a meta de XP do nível (700 / 1.200 / 1.500) e média de fôlego e técnica ≥ 6 nas últimas 3. Aprovação: todos os rounds, sem dor, técnica ≥ 6 e fôlego ≥ 5. O nível nunca desce sozinho.

XP: base 80/100/120 por nível (× 0,6 na versão curta, × 0,5 se não completou ou parou por dor) + 2 por minuto de trabalho; prova aprovada +100. Boxe na academia: 30 no toque rápido, ou 1/min (mínimo 30, até 120 min), +15 se mais intenso, limite de 120 por dia.

Regras com o Loadup (o boxe vem primeiro):
- A sessão do PunchUp conta como dia de boxe. Ela SUBSTITUI um boxe de academia perdido, não entra a mais.
- Meta semanal de boxe: 3 dias (academia + PunchUp), separada da meta de força.
- Musculação no mesmo dia: depois do boxe ou com 6 h de intervalo, nunca antes.
- Avisos no app (sugere a versão curta): mais de 4 dias de boxe na semana; Avançado ou Intermediário completo na véspera do treino de perna pesada; duas sessões do PunchUp no mesmo dia.
- Quando reduzir: dor → parar na hora e procurar um profissional se persistir; velocidade ou footwork caindo no boxe da academia → reduzir o PunchUp primeiro (curta ou pular); duas notas de boxe ≤ 5 seguidas → cortar o circuito, depois a versão curta; fôlego ou técnica ≤ 4 → repetir a sessão antes de avançar.`;
