import { utcToZonedTime } from 'date-fns-tz';
import { addSaoPauloDays, saoPauloDayKey } from '../common/utils/timezone.util';
import { measureTypeOf } from '../common/exercise/measure-type';
import { saoPauloWeekStart } from '../progression/week-streak';
import { lowBoxingStreak } from './program.logic';

/**
 * Regras puras da fase 2e (fila, ciclo, corte, semana). Os serviços buscam os
 * dados e chamam estas funções; os testes de unidade também.
 */

const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WEEKDAYS_SHORT = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export type QueueState = 'done' | 'next' | 'blocked' | 'optional' | 'pending';

export interface QueueWorkout {
  id: string;
  name: string;
  label: string;
}

export interface QueueEntry {
  workoutId: string;
  name: string;
  label: string;
  optional: boolean;
  state: QueueState;
  /** Feito na semana atual (seg–dom, SP), mesmo quando é o próximo de novo. */
  doneThisWeek: boolean;
  lastDoneAt: Date | null;
  /** Aviso forte, não trava: começar antes pede confirmação na tela. */
  blockedUntil: Date | null;
  reason: string | null;
}

export interface RestRuleInput {
  workoutIds: string[];
  minHours: number;
}

/** "quinta", "hoje às 18h" ou "amanhã" (no fuso de SP). */
export function releaseDayText(until: Date, now: Date): string {
  const untilKey = saoPauloDayKey(until);
  if (untilKey === saoPauloDayKey(now)) {
    return `hoje às ${utcToZonedTime(until, 'America/Sao_Paulo').getHours()}h`;
  }
  if (untilKey === saoPauloDayKey(addSaoPauloDays(now, 1))) return 'amanhã';
  const [y, m, d] = untilKey.split('-').map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/**
 * Até quando a regra de descanso segura o treino: o maior "feito em + horas"
 * dos outros treinos das regras que o incluem, se ainda estiver no futuro.
 */
export function blockFor(
  workoutId: string,
  rules: RestRuleInput[],
  lastDoneAt: Map<string, Date>,
  labels: Map<string, string>,
  now: Date,
): { blockedUntil: Date; reason: string } | null {
  let worst: { until: Date; minHours: number; otherId: string } | null = null;
  for (const rule of rules) {
    if (!rule.workoutIds.includes(workoutId)) continue;
    for (const otherId of rule.workoutIds) {
      if (otherId === workoutId) continue;
      const doneAt = lastDoneAt.get(otherId);
      if (!doneAt || doneAt > now) continue;
      const until = new Date(doneAt.getTime() + rule.minHours * 3_600_000);
      if (until > now && (!worst || until > worst.until)) worst = { until, minHours: rule.minHours, otherId };
    }
  }
  if (!worst) return null;
  return {
    blockedUntil: worst.until,
    reason: `Liberado ${releaseDayText(worst.until, now)} · ${worst.minHours} h depois do ${labels.get(worst.otherId) ?? 'outro treino'}`,
  };
}

/**
 * Estado de cada treino do programa. O próximo da fila fica "next" mesmo com
 * a regra de descanso pendente (blockedUntil vem preenchido); os outros:
 * feito na semana > bloqueado > opcional > pendente.
 */
export function buildQueue(input: {
  rotation: QueueWorkout[];
  optional: QueueWorkout[];
  nextId: string | null;
  lastDoneAt: Map<string, Date>;
  rules: RestRuleInput[];
  now: Date;
}): QueueEntry[] {
  const { rotation, optional, nextId, lastDoneAt, rules, now } = input;
  const labels = new Map([...rotation, ...optional].map((w) => [w.id, w.label]));
  const thisWeek = saoPauloWeekStart(now);
  const entry = (w: QueueWorkout, isOptional: boolean): QueueEntry => {
    const last = lastDoneAt.get(w.id) ?? null;
    const doneThisWeek = !!last && saoPauloWeekStart(last) === thisWeek;
    const block = blockFor(w.id, rules, lastDoneAt, labels, now);
    let state: QueueState;
    if (w.id === nextId) state = 'next';
    else if (doneThisWeek) state = 'done';
    else if (block) state = 'blocked';
    else if (isOptional) state = 'optional';
    else state = 'pending';
    return {
      workoutId: w.id,
      name: w.name,
      label: w.label,
      optional: isOptional,
      state,
      doneThisWeek,
      lastDoneAt: last,
      blockedUntil: block?.blockedUntil ?? null,
      reason: block?.reason ?? null,
    };
  };
  return [...rotation.map((w) => entry(w, false)), ...optional.map((w) => entry(w, true))];
}

// ---- Ciclo

export interface CycleInfo {
  cycle: number;
  week: number;
  cycleWeeks: number;
  started: boolean;
  rirMin: number | null;
  rirMax: number | null;
  volumeMultiplier: number;
  deload: boolean;
  /** Semana de deload do ciclo (a primeira com volume < 1), se houver. */
  deloadWeek: number | null;
  /**
   * Antes contava dias; com a semana pelos treinos não há data certa: sempre null.
   * Use sessionsUntilDeload.
   */
  daysUntilDeload: number | null;
  /** Treinos da fila até começar o próximo deload (0 = estamos nele; null = sem deload). */
  sessionsUntilDeload: number | null;
  /** Treinos da fila feitos nesta semana do programa e quantos ela tem (uma volta da fila). */
  weekSessionsDone: number;
  weekSessions: number;
  /** Começo de ciclo depois do primeiro: +1 incremento nos principais. */
  incrementMain: boolean;
  /** Dia (SP) do primeiro treino da semana atual do programa (hoje, se ainda não tem nenhum). */
  weekStart: string;
}

export function cycleInfo(input: {
  cycle: number;
  week: number;
  started: boolean;
  cycleWeeks: number;
  rirMin: number | null;
  rirMax: number | null;
  volumeMultiplier: number;
  deload: boolean;
  weeks: Array<{ week: number; volumeMultiplier: number }>;
  weekSessionsDone: number;
  weekSessions: number;
  /** Dia do primeiro treino desta semana do programa (null: nenhum ainda). */
  weekStartDate: Date | null;
  now: Date;
}): CycleInfo {
  const deloadWeek = [...input.weeks].sort((a, b) => a.week - b.week).find((w) => w.volumeMultiplier < 1)?.week ?? null;
  // A semana do programa é uma volta da fila: o deload chega pelos treinos, não pelos dias.
  let sessionsUntilDeload: number | null = null;
  if (deloadWeek !== null) {
    if (input.deload) sessionsUntilDeload = 0;
    else {
      const weeksAhead = input.week < deloadWeek ? deloadWeek - input.week : input.cycleWeeks - input.week + deloadWeek;
      sessionsUntilDeload = weeksAhead * input.weekSessions - input.weekSessionsDone;
    }
  }
  return {
    cycle: input.cycle,
    week: input.week,
    cycleWeeks: input.cycleWeeks,
    started: input.started,
    rirMin: input.rirMin,
    rirMax: input.rirMax,
    volumeMultiplier: input.volumeMultiplier,
    deload: input.deload,
    deloadWeek,
    daysUntilDeload: null,
    sessionsUntilDeload,
    weekSessionsDone: input.weekSessionsDone,
    weekSessions: input.weekSessions,
    incrementMain: input.started && input.cycle > 1 && input.week === 1,
    weekStart: saoPauloDayKey(input.weekStartDate ?? input.now),
  };
}

const dayNumber = (value: Date) => {
  const [y, m, d] = saoPauloDayKey(value).split('-').map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
};

// ---- Exercícios principais e acessórios

interface ExerciseShape {
  _id: string;
  name: string;
  groupId?: string;
  isMain?: boolean;
  measureType?: string | null;
  series?: Array<{ repsMin?: number; durationSec?: number; distanceM?: number; perSide?: boolean }>;
}

/**
 * Principais do treino: os marcados isMain; sem nenhum marcado, o primeiro
 * exercício de carga × reps fora de circuito.
 */
export function mainExerciseIds(exercises: ExerciseShape[]): string[] {
  const flagged = exercises.filter((e) => e.isMain === true).map((e) => e._id);
  if (flagged.length) return flagged;
  const first = exercises.find((e) => !e.groupId && measureTypeOf(e) === 'load_reps');
  return first ? [first._id] : [];
}

// ---- Corte por notas de boxe

export type CutAction = 'cut_circuit' | 'cut_accessories';

export interface CutTarget {
  workoutId: string;
  name: string;
  label: string;
  circuitExerciseIds: string[];
  accessoryExerciseIds: string[];
}

/**
 * 2 notas de boxe ≤ 5 seguidas: cortar os circuitos; se continuar (3 ou
 * mais), cortar também os acessórios (o que não é principal nem circuito).
 * Vale para qualquer treino do programa, não só para um "C".
 */
export function cutRecommendation(
  boxingRatingsNewestFirst: number[],
  workouts: Array<{ id: string; name: string; label: string; exercises: ExerciseShape[] }>,
): { action: CutAction | null; lowStreak: number; targets: CutTarget[]; message: string | null } {
  const lowStreak = lowBoxingStreak(boxingRatingsNewestFirst);
  if (lowStreak < 2) return { action: null, lowStreak, targets: [], message: null };
  const action: CutAction = lowStreak >= 3 ? 'cut_accessories' : 'cut_circuit';
  const targets = workouts
    .map((w) => {
      const main = new Set(mainExerciseIds(w.exercises));
      return {
        workoutId: w.id,
        name: w.name,
        label: w.label,
        circuitExerciseIds: w.exercises.filter((e) => e.groupId).map((e) => e._id),
        accessoryExerciseIds:
          action === 'cut_accessories' ? w.exercises.filter((e) => !e.groupId && !main.has(e._id)).map((e) => e._id) : [],
      };
    })
    .filter((t) => t.circuitExerciseIds.length || t.accessoryExerciseIds.length);
  const circuitLabels = targets.filter((t) => t.circuitExerciseIds.length).map((t) => t.label);
  const owners = circuitLabels.length ? ` (${circuitLabels.join(', ')})` : '';
  return {
    action,
    lowStreak,
    targets,
    message:
      action === 'cut_circuit'
        ? `${lowStreak} notas de boxe ≤ 5 seguidas: corte os circuitos${owners}`
        : `${lowStreak} notas de boxe ≤ 5 seguidas: corte os circuitos${owners} e os acessórios`,
  };
}

// ---- Semana (seg–dom, SP)

export interface WeekDay {
  day: string;
  weekday: string;
  today: boolean;
  future: boolean;
  sessions: Array<{ sessionId: string; workoutId: string | null; name: string | null; label: string | null; status: string }>;
  boxing: boolean;
  /** Sem treino nem boxe (dias futuros também contam como livres). */
  free: boolean;
}

export function weekSummary(input: {
  date: Date;
  now: Date;
  target: number;
  sessions: Array<{ _id: unknown; date: Date; status: string; workoutId?: unknown; workoutName?: string | null }>;
  boxingDays: Date[];
  labels: Map<string, string>;
}) {
  const startMs = saoPauloWeekStart(input.date);
  const todayKey = saoPauloDayKey(input.now);
  const boxing = new Set(input.boxingDays.map(saoPauloDayKey));
  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const key = new Date(startMs + i * 86_400_000).toISOString().slice(0, 10);
    const sessions = input.sessions
      .filter((s) => saoPauloDayKey(s.date) === key && s.status !== 'skipped')
      .map((s) => {
        const workoutId = s.workoutId ? String(s.workoutId) : null;
        return {
          sessionId: String(s._id),
          workoutId,
          name: s.workoutName ?? null,
          label: workoutId ? (input.labels.get(workoutId) ?? null) : null,
          status: s.status,
        };
      });
    return {
      day: key,
      weekday: WEEKDAYS_SHORT[(i + 1) % 7],
      today: key === todayKey,
      future: key > todayKey,
      sessions,
      boxing: boxing.has(key),
      free: !sessions.length && !boxing.has(key),
    };
  });
  const done = days.reduce((n, d) => n + d.sessions.filter((s) => s.status === 'completed').length, 0);
  return {
    weekStart: days[0].day,
    weekEnd: days[6].day,
    target: input.target,
    done,
    remaining: Math.max(0, input.target - done),
    boxingDays: days.filter((d) => d.boxing).length,
    freeDays: days.filter((d) => d.free).length,
    days,
  };
}
