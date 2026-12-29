import { saoPauloDayKey } from '../common/utils/timezone.util';
import type { Exercise } from '../training-sheet/schemas/exercise.schema';
import type { Series } from '../training-sheet/schemas/series.schema';
import { isWorkSet } from '../common/series/series-type';

/** Semana do ciclo como a API devolve (rirMin/rirMax null = sem alvo, ex. deload). */
export interface WeekPlan {
  week: number;
  rirMin: number | null;
  rirMax: number | null;
  volumeMultiplier: number;
}

/**
 * Plano padrão (loadup-brief.md): S1 RIR 3 · S2 RIR 2 · S3 RIR 1–2 ·
 * S4 deload (−40% de séries, mesma carga).
 */
export const DEFAULT_WEEKS: WeekPlan[] = [
  { week: 1, rirMin: 3, rirMax: 3, volumeMultiplier: 1 },
  { week: 2, rirMin: 2, rirMax: 2, volumeMultiplier: 1 },
  { week: 3, rirMin: 1, rirMax: 2, volumeMultiplier: 1 },
  { week: 4, rirMin: null, rirMax: null, volumeMultiplier: 0.6 },
];

export const isDeload = (week: Pick<WeekPlan, 'volumeMultiplier'>) => week.volumeMultiplier < 1;

const dayNumber = (value: Date) => {
  const [y, m, d] = saoPauloDayKey(value).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

/** O programa já começou (dia de início no calendário de SP)? */
export const programStarted = (startDate: Date, today: Date) =>
  dayNumber(today) >= dayNumber(startDate);

/**
 * Ciclo e semana pelos treinos, não pelos dias: uma semana do programa é uma
 * volta inteira da fila (A, B, C…). Só vira de semana quando a volta fecha;
 * ficar dias sem treinar não pula semana. Opcionais (D) não contam.
 */
export function trainingPosition(
  rotationSessionsDone: number,
  sessionsPerWeek: number,
  cycleWeeks: number,
) {
  const perWeek = Math.max(1, sessionsPerWeek);
  const done = Math.max(0, Math.floor(rotationSessionsDone));
  const weeksDone = Math.floor(done / perWeek);
  const weeks = Math.max(1, cycleWeeks);
  return {
    cycle: Math.floor(weeksDone / weeks) + 1,
    week: (weeksDone % weeks) + 1,
    /** Treinos da fila já feitos nesta semana e quantos ela tem. */
    weekSessionsDone: done % perWeek,
    weekSessions: perWeek,
  };
}

/** A semana do plano (ou uma neutra, se o plano não a descreve). */
export function weekPlan(weeks: WeekPlan[], week: number): WeekPlan {
  return (
    weeks.find((w) => w.week === week) ?? { week, rirMin: null, rirMax: null, volumeMultiplier: 1 }
  );
}

/** Próximo da fila depois do último treino da fila concluído (D não conta). */
export function nextInRotation(rotation: string[], lastDone: string | null): string | null {
  if (!rotation.length) return null;
  const index = lastDone ? rotation.indexOf(lastDone) : -1;
  return rotation[(index + 1) % rotation.length];
}

/**
 * Treino com o volume da semana: no deload ficam ceil(n × 0,6) séries de
 * trabalho de cada exercício (aquecimento e ajuste continuam) e
 * ceil(voltas × 0,6) voltas nos circuitos. Os números de ordem das séries não
 * mudam: o registro de cada série continua casando com a série planejada.
 */
export function scaleExercises(exercises: Exercise[], multiplier: number) {
  return exercises.map((exercise) => {
    const workingTotal = exercise.series.filter((s) => isWorkSet(s.type)).length;
    if (multiplier >= 1) {
      return { ...exercise, plannedWorkingSets: workingTotal, originalWorkingSets: workingTotal };
    }
    const keep = Math.ceil(workingTotal * multiplier);
    let seen = 0;
    const series = exercise.series.filter((s: Series) => {
      if (!isWorkSet(s.type)) return true;
      seen += 1;
      return seen <= keep;
    });
    return {
      ...exercise,
      series,
      ...(exercise.rounds !== undefined && { rounds: Math.ceil(exercise.rounds * multiplier) }),
      ...(exercise.rounds !== undefined && { originalRounds: exercise.rounds }),
      plannedWorkingSets: keep,
      originalWorkingSets: workingTotal,
    };
  });
}

export type ProgramWarning =
  | { code: 'already_trained_today'; message: string }
  | { code: 'boxing_today'; message: string }
  | {
      code: 'min_gap';
      message: string;
      otherWorkoutId: string;
      otherWorkoutName: string;
      hoursSince: number;
      minHours: number;
    }
  | { code: 'boxing_low_ratings'; message: string; level: 1 | 2; count: number };

/** Notas de boxe ≤ 5 seguidas, da mais recente para trás. */
export function lowBoxingStreak(boxingRatingsNewestFirst: number[]): number {
  let count = 0;
  for (const rating of boxingRatingsNewestFirst) {
    if (rating > 5) break;
    count += 1;
  }
  return count;
}

/** "do A", "do A e do C", ou "" sem treino com circuito conhecido. */
function circuitOwners(labels: string[]) {
  if (!labels.length) return '';
  return ' ' + labels.map((l) => `do ${l}`).join(labels.length === 2 ? ' e ' : ', ');
}

/**
 * 2 notas de boxe ≤ 5 seguidas sugerem cortar o circuito; 3 ou mais, também
 * os acessórios. `circuitLabels` = rótulos dos treinos que têm circuito.
 */
export function boxingLowRatingsWarning(
  boxingRatingsNewestFirst: number[],
  circuitLabels: string[] = [],
): ProgramWarning | null {
  const count = lowBoxingStreak(boxingRatingsNewestFirst);
  if (count < 2) return null;
  const level: 1 | 2 = count >= 3 ? 2 : 1;
  const owners = circuitOwners(circuitLabels);
  return {
    code: 'boxing_low_ratings',
    level,
    count,
    message:
      level === 1
        ? `${count} notas de boxe ≤ 5 seguidas: corte o circuito${owners}`
        : `${count} notas de boxe ≤ 5 seguidas: corte o circuito${owners} e os acessórios`,
  };
}

/** Intervalo mínimo entre treinos (ex.: 48 h entre A e C) para o treino candidato. */
export function minGapWarnings(
  candidateId: string,
  rules: Array<{ workoutIds: string[]; minHours: number }>,
  lastDoneAt: Map<string, Date>,
  names: Map<string, string>,
  now: Date,
): ProgramWarning[] {
  const warnings: ProgramWarning[] = [];
  for (const rule of rules) {
    if (!rule.workoutIds.includes(candidateId)) continue;
    for (const otherId of rule.workoutIds) {
      if (otherId === candidateId) continue;
      const doneAt = lastDoneAt.get(otherId);
      if (!doneAt) continue;
      const hoursSince = (now.getTime() - doneAt.getTime()) / 3_600_000;
      if (hoursSince >= 0 && hoursSince < rule.minHours) {
        const otherName = names.get(otherId) ?? 'outro treino';
        warnings.push({
          code: 'min_gap',
          otherWorkoutId: otherId,
          otherWorkoutName: otherName,
          hoursSince: Math.floor(hoursSince),
          minHours: rule.minHours,
          message: `Faz ${Math.floor(hoursSince)} h que você fez ${otherName}; o plano pede ${rule.minHours} h entre os dois`,
        });
      }
    }
  }
  return warnings;
}
