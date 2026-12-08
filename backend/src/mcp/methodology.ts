/**
 * Metodologia do plano (loadup-brief.md, "Contexto: metodologia e plano"),
 * devolvida por get_training_plan para o Claude montar e ajustar treinos
 * seguindo as mesmas regras do app.
 */
export const TRAINING_METHODOLOGY = `Atleta: treina boxe 3 a 4 vezes por semana, em dias variáveis, quase sempre com escola de combate no fim do treino. Não faz sparring. Sem lesões. Objetivos: transferir força e potência para o boxe e ter um físico mais estético. Vinha de um ABCDE com 6–8 repetições até a falha.

Princípios:
1. O boxe é a prioridade. Se velocidade ou footwork caírem, corta-se volume da academia, nunca o boxe.
2. Exercícios principais pesados (3–6 reps), mas sem falha: RIR 2–3, com intenção máxima de velocidade.
3. Ordem da sessão: aquecimento (8 min) → potência → força → acessórios de estética → prevenção (core, pescoço, manguito).
4. Falha só nos músculos pequenos (deltoide lateral, braços). Cerca de 10–12 séries semanais por grande grupo.
5. Sem cardio extra: o boxe com escola de combate já é o condicionamento.
6. Descanso: 2–3 min nos exercícios de força, 60–90 s no resto.

Organização semanal: fila de treinos (hoje A → B → C, com D opcional), encaixada conforme os dias de boxe.
- No mesmo dia do boxe: 6 h ou mais de intervalo, ou a musculação logo depois do boxe, nunca antes.
- O treino de perna pesada nunca na véspera do boxe mais importante da semana.
- 48 h entre A e C (regra de descanso do programa; é aviso, não trava).
- 1 dia de descanso total por semana. Meta: 3 treinos por semana.
- O opcional só se sobrar dia e energia.

Periodização (ciclos de 4 semanas): S1 RIR 3 · S2 RIR 2 · S3 RIR 1–2 (pico de carga) · S4 deload (−40% de séries, mesma carga). O ciclo seguinte começa com +1 incremento de carga nos exercícios principais.

Progressão de carga: bateu o topo da faixa de reps em todas as séries de trabalho no RIR alvo da semana → sobe 1 incremento (halter 2 kg, barra 2,5 kg, peso do corpo +1 rep, distância +5 m).

Monitoramento: depois de cada treino, notas de 0 a 10 para esforço, sono e boxe. Duas notas de boxe ≤ 5 seguidas: cortar primeiro os circuitos, depois os acessórios.

Tipos de série: warmup (aquecimento), adaptation (ajuste/aproximação), work (trabalho), drop (drop set), failure (até a falha). Medida do exercício: load_reps (carga × reps), bodyweight_reps (peso do corpo, carga extra opcional), time (segundos), distance (metros). perSide = unilateral (cada série dos dois lados).`;
