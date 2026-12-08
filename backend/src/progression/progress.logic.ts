/**
 * Regras puras de progresso (fase 2e): e1RM e volume semanal por músculo.
 */

/**
 * e1RM: Epley ajustado pelo RIR, carga × (1 + (reps + RIR) / 30), só quando
 * reps + RIR ≤ 12. Sem RIR, Epley simples com reps ≤ 10. Fora disso, null
 * (a estimativa perde a confiança). Arredondado a 0,1 kg.
 */
export function estimateE1rm(weight: number | null | undefined, reps: number | null | undefined, rir?: number | null): number | null {
  if (typeof weight !== 'number' || typeof reps !== 'number' || weight <= 0 || reps <= 0) return null;
  const hasRir = typeof rir === 'number' && rir >= 0;
  const effective = hasRir ? reps + rir : reps;
  if (effective > (hasRir ? 12 : 10)) return null;
  return Math.round(weight * (1 + effective / 30) * 10) / 10;
}

/** Faixa alvo de séries semanais por grupo muscular. */
export const WEEKLY_SETS_TARGET = { min: 10, max: 12 } as const;

/**
 * Peso de uma série registrada na contagem semanal: unilateral registrada por
 * lado (side) vale meia série de cada lado, para a série dos dois lados
 * contar 1.
 */
export const weeklySetWeight = (record: { side?: string | null }) =>
  record.side === 'left' || record.side === 'right' ? 0.5 : 1;

export function weeklySetsStatus(sets: number): 'below' | 'within' | 'above' {
  if (sets < WEEKLY_SETS_TARGET.min) return 'below';
  if (sets > WEEKLY_SETS_TARGET.max) return 'above';
  return 'within';
}

/** "ciclo 2 · semana 3" (ou "· deload") da sessão do programa; null fora do programa. */
export function sessionCycleLabel(program?: { cycle: number; week: number; deload?: boolean } | null): string | null {
  if (!program) return null;
  return `ciclo ${program.cycle} · semana ${program.week}${program.deload ? ' · deload' : ''}`;
}
