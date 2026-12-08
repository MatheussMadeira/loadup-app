import { incrementUnit, MeasureType } from '../common/exercise/measure-type';
import { isWorkSet } from '../common/series/series-type';

/**
 * Sugestão da próxima carga (fase 2e): "Última vez: 24 kg × 6 · subir para 26".
 * Regra: todas as séries de trabalho da última sessão chegaram ao topo da
 * faixa de reps no RIR alvo da semana (RIR feito ≥ alvo, ou sem RIR anotado)
 * → +1 incremento. No deload, mesma carga. No começo de um ciclo novo, os
 * principais sobem 1 incremento.
 */

export interface SuggestionRecord {
  seriesType: string;
  seriesOrder: number;
  weight?: number | null;
  repsCompleted?: number | null;
  rirActual?: number | null;
  durationSec?: number | null;
  distanceM?: number | null;
}

export interface SuggestionInput {
  measureType: MeasureType;
  increment: number;
  isMain: boolean;
  /** Topo da faixa de reps de cada série de trabalho planejada (pela ordem); null = sem faixa. */
  repsMaxByOrder: Map<number, number>;
  lastSession: {
    date: Date;
    records: SuggestionRecord[];
    program?: { cycle: number; rirMin: number | null; deload: boolean } | null;
  } | null;
  /** Onde o programa está agora (null = sem modo programa). */
  current: { cycle: number; deload: boolean; incrementMain: boolean } | null;
}

export type SuggestionAction = 'increase' | 'keep' | 'deload' | 'cycle_increase' | 'no_history';

export interface Suggestion {
  action: SuggestionAction;
  last: { weight: number | null; reps: number | null; rirActual: number | null; durationSec: number | null; distanceM: number | null } | null;
  next: { weight: number | null; reps: number | null; durationSec: number | null; distanceM: number | null } | null;
  increment: number;
  unit: 'kg' | 'rep' | 'm' | 's';
  reason: string;
  text: string | null;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100).replace('.', ','));
const round = (n: number) => Math.round(n * 100) / 100;

/** A série de referência: a de trabalho mais pesada (no empate, mais reps / mais tempo / mais distância). */
function topWorkSet(records: SuggestionRecord[]): SuggestionRecord | null {
  const work = records.filter((r) => isWorkSet(r.seriesType));
  if (!work.length) return null;
  const score = (r: SuggestionRecord) => [r.weight ?? 0, r.repsCompleted ?? 0, r.durationSec ?? 0, r.distanceM ?? 0];
  return work.reduce((best, r) => {
    const a = score(r);
    const b = score(best);
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i] ? r : best;
    return best;
  });
}

function describe(measure: MeasureType, v: { weight: number | null; reps: number | null; durationSec: number | null; distanceM: number | null }) {
  switch (measure) {
    case 'time':
      return `${fmt(v.durationSec ?? 0)} s`;
    case 'distance':
      return `${fmt(v.distanceM ?? 0)} m${v.weight ? ` com ${fmt(v.weight)} kg` : ''}`;
    case 'bodyweight_reps':
      return v.weight ? `+${fmt(v.weight)} kg × ${v.reps ?? 0}` : `${v.reps ?? 0} reps`;
    default:
      return `${fmt(v.weight ?? 0)} kg × ${v.reps ?? 0}`;
  }
}

/** Só a parte que muda, para "subir para …". */
function target(measure: MeasureType, v: { weight: number | null; reps: number | null; durationSec: number | null; distanceM: number | null }) {
  switch (measure) {
    case 'time':
      return `${fmt(v.durationSec ?? 0)} s`;
    case 'distance':
      return `${fmt(v.distanceM ?? 0)} m`;
    case 'bodyweight_reps':
      return `${v.reps ?? 0} reps`;
    default:
      return fmt(v.weight ?? 0);
  }
}

/** Topo da faixa atingido no RIR alvo em todas as séries de trabalho. */
function hitTopOfRange(records: SuggestionRecord[], repsMaxByOrder: Map<number, number>, rirTarget: number | null) {
  const work = records.filter((r) => isWorkSet(r.seriesType));
  if (!work.length) return false;
  const fallbackTop = repsMaxByOrder.size ? Math.max(...repsMaxByOrder.values()) : null;
  return work.every((r) => {
    const top = repsMaxByOrder.get(r.seriesOrder) ?? fallbackTop;
    if (top === null || typeof r.repsCompleted !== 'number' || r.repsCompleted < top) return false;
    return rirTarget === null || typeof r.rirActual !== 'number' || r.rirActual >= rirTarget;
  });
}

export function suggestNext(input: SuggestionInput): Suggestion {
  const unit = incrementUnit(input.measureType);
  const base = { increment: input.increment, unit };
  const top = input.lastSession ? topWorkSet(input.lastSession.records) : null;
  if (!input.lastSession || !top) {
    return { ...base, action: 'no_history', last: null, next: null, reason: 'Sem série de trabalho registrada ainda', text: null };
  }
  const last = {
    weight: top.weight ?? null,
    reps: top.repsCompleted ?? null,
    rirActual: top.rirActual ?? null,
    durationSec: top.durationSec ?? null,
    distanceM: top.distanceM ?? null,
  };
  const same = { weight: last.weight, reps: last.reps, durationSec: last.durationSec, distanceM: last.distanceM };
  const bumped = () => {
    const inc = input.increment;
    switch (input.measureType) {
      case 'time':
        return { ...same, durationSec: round((last.durationSec ?? 0) + inc) };
      case 'distance':
        return { ...same, distanceM: round((last.distanceM ?? 0) + inc) };
      case 'bodyweight_reps':
        return { ...same, reps: (last.reps ?? 0) + Math.max(1, Math.round(inc)) };
      default:
        return { ...same, weight: round((last.weight ?? 0) + inc) };
    }
  };
  const lastText = `Última vez: ${describe(input.measureType, last)}`;

  let action: SuggestionAction;
  let reason: string;
  if (input.current?.deload) {
    action = 'deload';
    reason = 'Semana de deload: menos séries, mesma carga';
  } else if (
    input.current?.incrementMain &&
    input.isMain &&
    (!input.lastSession.program || input.lastSession.program.cycle < input.current.cycle)
  ) {
    action = 'cycle_increase';
    reason = 'Ciclo novo: exercício principal sobe 1 incremento';
  } else if (input.lastSession.program?.deload) {
    action = 'keep';
    reason = 'Última vez foi deload: repita a carga';
  } else if (hitTopOfRange(input.lastSession.records, input.repsMaxByOrder, input.lastSession.program?.rirMin ?? null)) {
    action = 'increase';
    reason = 'Topo da faixa de reps no RIR alvo em todas as séries';
  } else {
    action = 'keep';
    reason = input.repsMaxByOrder.size ? 'Ainda não chegou ao topo da faixa em todas as séries' : 'Sem faixa de reps no treino';
  }
  const next = action === 'increase' || action === 'cycle_increase' ? bumped() : same;
  const text =
    action === 'increase' || action === 'cycle_increase'
      ? `${lastText} · subir para ${target(input.measureType, next)}`
      : `${lastText} · manter ${target(input.measureType, next)}`;
  return { ...base, action, last, next, reason, text };
}
