import type {
  Exercise,
  LoggedSet,
  ProgramNext,
  ProgramOption,
  ProgramWarning,
  Series,
  TrainingDay,
  TrainingSession,
  UpdateRecordPayload,
} from "@/types";

import { localSessionId } from "./localSession";

export type SeriesMeasure = "reps" | "time" | "distance";

/** Como a série é medida: repetições (padrão), tempo (s) ou distância (m). */
export function measureOf(series: Pick<Series, "repsMin" | "durationSec" | "distanceM">): SeriesMeasure {
  const hasReps = series.repsMin !== undefined && series.repsMin !== null;
  if (!hasReps && series.durationSec !== undefined) return "time";
  if (!hasReps && series.distanceM !== undefined) return "distance";
  return "reps";
}

/** Meta da série para exibir: "8–12 reps", "45 s", "200 m", com "por lado". */
export function seriesGoalLabel(series: Series): string {
  const measure = measureOf(series);
  let base: string;
  if (measure === "time") base = `${series.durationSec} s`;
  else if (measure === "distance") base = `${series.distanceM} m`;
  else if (series.repsMin === series.repsMax) base = `${series.repsMin} reps`;
  else base = `${series.repsMin}–${series.repsMax} reps`;
  return series.perSide ? `${base} por lado` : base;
}

/** Partes do resumo de uma série registrada, já sem campos ausentes. */
export function recordParts(record: LoggedSet): Array<{ value: string; unit: string }> {
  const parts: Array<{ value: string; unit: string }> = [];
  if (record.weight !== undefined && record.weight !== null) {
    parts.push({ value: String(record.weight), unit: "kg" });
  }
  if (record.repsCompleted !== undefined && record.repsCompleted !== null) {
    parts.push({ value: String(record.repsCompleted), unit: " reps" });
  }
  if (record.durationSec !== undefined) parts.push({ value: String(record.durationSec), unit: " s" });
  if (record.distanceM !== undefined) parts.push({ value: String(record.distanceM), unit: " m" });
  parts.push({ value: String(record.restTime), unit: "s desc." });
  return parts;
}

/** Volume (kg × reps) da série; zero numa série de tempo ou distância. */
export function recordVolume(record: LoggedSet): number {
  return (record.weight ?? 0) * (record.repsCompleted ?? 0);
}

/**
 * Exercício de circuito (groupId + rounds): a série do plano se repete a cada
 * volta, então ele passa a ter `rounds` séries (seriesOrder = número da volta).
 */
export function expandCircuit(exercise: Exercise): Exercise {
  if (!exercise.groupId || !exercise.rounds || exercise.series.length === 0) return exercise;
  const series = Array.from(
    { length: exercise.rounds },
    (_, round) => exercise.series[Math.min(round, exercise.series.length - 1)],
  );
  return { ...exercise, series };
}

export interface ExecutionStep {
  exerciseIndex: number;
  seriesIndex: number;
  /** Só em circuito: volta atual e total. */
  round?: number;
  rounds?: number;
}

/**
 * Próxima etapa depois de `from`, pulando os exercícios marcados como
 * pulados (num circuito o exercício pulado some das voltas seguintes).
 * -1 = acabou o treino.
 */
export function nextStepIndex(steps: ExecutionStep[], from: number, skipped: ReadonlySet<number>): number {
  for (let i = from + 1; i < steps.length; i += 1) {
    if (!skipped.has(steps[i].exerciseIndex)) return i;
  }
  return -1;
}

/**
 * Ordem de execução: exercício por exercício, série por série; num circuito
 * (exercícios seguidos com o mesmo groupId), volta por volta, passando por
 * todos os exercícios do grupo em cada volta. Espera as séries já expandidas.
 */
export function executionOrder(exercises: Exercise[]): ExecutionStep[] {
  const steps: ExecutionStep[] = [];
  let i = 0;
  while (i < exercises.length) {
    const groupId = exercises[i].groupId;
    if (!groupId) {
      exercises[i].series.forEach((_, s) => steps.push({ exerciseIndex: i, seriesIndex: s }));
      i += 1;
      continue;
    }
    let end = i;
    while (end + 1 < exercises.length && exercises[end + 1].groupId === groupId) end += 1;
    const rounds = Math.max(...exercises.slice(i, end + 1).map((e) => e.series.length));
    for (let r = 0; r < rounds; r++) {
      for (let e = i; e <= end; e++) {
        if (r < exercises[e].series.length) {
          steps.push({ exerciseIndex: e, seriesIndex: r, round: r + 1, rounds });
        }
      }
    }
    i = end + 1;
  }
  return steps;
}

/** O treino do programa no formato que a tela da sessão usa (dia da ficha). */
export function buildProgramDay(option: Pick<ProgramOption, "exercises">, dayOfWeek: TrainingDay["dayOfWeek"]): TrainingDay {
  return {
    dayOfWeek,
    status: "training",
    exercises: option.exercises.map((exercise) => expandCircuit(exercise)),
  };
}

/** Texto de um aviso do /program/next, escolhido pelo code (a mensagem da API é o fallback). */
export function warningText(warning: ProgramWarning): string {
  switch (warning.code) {
    case "already_trained_today":
      return "Você já treinou hoje.";
    case "boxing_today":
      return "Boxe registrado hoje: pegue mais leve se o corpo pedir.";
    case "min_gap":
      return warning.otherWorkoutName && warning.minHours
        ? `Menos de ${warning.minHours} h desde o ${warning.otherWorkoutName}` +
            (warning.hoursSince !== undefined ? ` (${warning.hoursSince} h).` : ".")
        : warning.message;
    case "boxing_low_ratings": {
      // A API cita os treinos com circuito ("do C", "do A e do X"): não há treino fixo.
      const owners = warning.message.match(/circuito( do .+?)?(?: e os acessórios)?$/)?.[1] ?? "";
      return warning.level === 2
        ? `${warning.count ?? 3} notas baixas seguidas no boxe: corte o circuito${owners} e os acessórios.`
        : `2 notas baixas seguidas no boxe: corte o circuito${owners}.`;
    }
    default:
      return (warning as ProgramWarning).message;
  }
}

/** Avisos sem repetir o mesmo code (o geral e o do treino podem coincidir). */
export function uniqueWarnings(...lists: ProgramWarning[][]): ProgramWarning[] {
  const seen = new Set<string>();
  const out: ProgramWarning[] = [];
  for (const warning of lists.flat()) {
    const key = `${warning.code}:${warning.otherWorkoutId ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(warning);
  }
  return out;
}

const WEEKDAYS: TrainingDay["dayOfWeek"][] = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];

/** Dia da semana de um YYYY-MM-DD, sem depender do fuso do aparelho. */
export function weekdayOf(day: string): TrainingDay["dayOfWeek"] {
  const [y, m, d] = day.split("-").map(Number);
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/** Sessão mostrada enquanto o início feito sem rede não chega ao servidor. */
export function buildLocalSession(input: {
  clientId: string;
  userId: string;
  date: string;
  workoutId: string;
  workoutName: string;
  program?: TrainingSession["program"];
  createdAt: number;
}): TrainingSession {
  const at = new Date(input.createdAt).toISOString();
  return {
    _id: localSessionId(input.clientId),
    userId: input.userId,
    date: input.date,
    dayOfWeek: weekdayOf(input.date),
    status: "partial",
    records: [],
    createdAt: at,
    updatedAt: at,
    activeSeconds: 0,
    workoutId: input.workoutId,
    workoutName: input.workoutName,
    ...(input.program && { program: input.program }),
  };
}

/**
 * Título do treino. Nome curto (rótulo, até 3 caracteres) ganha o prefixo:
 * "A" → "Treino A". Nome livre ("Força inferior + puxar") ou que já começa
 * com "Treino" fica como está.
 */
export function workoutTitle(name: string): string {
  const trimmed = name.trim();
  return trimmed.length <= 3 && !/^treino\b/i.test(trimmed) ? `Treino ${trimmed}` : trimmed;
}

/**
 * Séries do exercício como o plano da semana pede. No deload o backend já
 * cortou as séries de trabalho (ceil(séries × 0,6)); aqui só mostra o corte.
 */
export function plannedSeriesLabel(exercise: {
  series: unknown[];
  groupId?: string;
  rounds?: number;
  originalRounds?: number;
  plannedWorkingSets?: number;
  originalWorkingSets?: number;
}): string {
  if (exercise.groupId && exercise.rounds) {
    const reduced = exercise.originalRounds !== undefined && exercise.originalRounds > exercise.rounds;
    return `${exercise.rounds} voltas${reduced ? ` (de ${exercise.originalRounds})` : ""}`;
  }
  const total = exercise.series.length;
  const label = `${total} ${total === 1 ? "série" : "séries"}`;
  const { plannedWorkingSets: planned, originalWorkingSets: original } = exercise;
  return planned !== undefined && original !== undefined && original > planned
    ? `${label} (trabalho ${planned} de ${original})`
    : label;
}

/**
 * Sessão de hoje para a tela inicial: a do cache (pode ser a local, iniciada
 * sem rede) vale se for de hoje e de um treino do programa; senão, a que veio
 * no /program/next.
 */
export function homeSession(
  cached: TrainingSession | undefined,
  fromNext: TrainingSession | null | undefined,
  today: string,
): TrainingSession | null {
  if (cached?.workoutId && cached.date.slice(0, 10) === today) return cached;
  return fromNext ?? null;
}

/** Valor de uma série em uma linha: "40 kg × 10 rep", "45 s", "200 m · 16 kg". */
export function recordValueText(record: {
  weight?: number;
  repsCompleted?: number;
  durationSec?: number;
  distanceM?: number;
}): string {
  if (record.repsCompleted !== undefined && record.repsCompleted !== null) {
    return `${record.weight ?? 0} kg × ${record.repsCompleted} rep`;
  }
  const amount =
    record.durationSec !== undefined
      ? `${record.durationSec} s`
      : record.distanceM !== undefined
        ? `${record.distanceM} m`
        : "—";
  return record.weight ? `${amount} · ${record.weight} kg` : amount;
}

/** Tipo de medida de uma série registrada. */
export function recordMeasure(record: Pick<LoggedSet, "durationSec" | "distanceM">): SeriesMeasure {
  if (typeof record.durationSec === "number") return "time";
  if (typeof record.distanceM === "number") return "distance";
  return "reps";
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * PATCH de uma série já registrada, com os limites do backend. Série de
 * tempo/distância manda o tempo ou a distância (e a carga, se houver); a de
 * reps manda carga e reps, como antes.
 */
export function recordUpdatePayload(
  record: Pick<LoggedSet, "durationSec" | "distanceM" | "weight">,
  input: { weight: string; reps: string; rest: string; amount: string },
  minWeight: number,
): UpdateRecordPayload {
  const restTime = clamp(parseInt(input.rest, 10) || 0, 0, 3600);
  const parsedWeight = parseFloat(input.weight);
  const measure = recordMeasure(record);
  if (measure === "reps") {
    return {
      weight: clamp(parsedWeight >= minWeight ? parsedWeight : minWeight, 0, 500),
      repsCompleted: clamp(parseInt(input.reps, 10) || 0, 0, 200),
      restTime,
    };
  }
  // Carga opcional: zerar só faz sentido se a série já tinha carga.
  const weight =
    parsedWeight > 0 ? clamp(parsedWeight, 0, 500) : record.weight !== undefined ? 0 : undefined;
  return {
    ...(weight !== undefined && { weight }),
    ...(measure === "time"
      ? { durationSec: clamp(parseInt(input.amount, 10) || 1, 1, 3600) }
      : { distanceM: clamp(parseFloat(input.amount) || 1, 1, 50000) }),
    restTime,
  };
}

export interface ProgramPlanCard {
  workoutId: string;
  title: string;
  tags: string[];
  exercises: Array<{ id: string; name: string; series: string }>;
}

/**
 * Aba "Plano" no modo programa (somente leitura, paliativo até a fase R): os
 * treinos na ordem da fila, os opcionais por último, com as séries da semana.
 */
export function programPlanCards(next: Pick<ProgramNext, "options">): ProgramPlanCard[] {
  const ordered = [
    ...next.options.filter((o) => !o.optional),
    ...next.options.filter((o) => o.optional),
  ];
  return ordered.map((o) => ({
    workoutId: o.workoutId,
    title: workoutTitle(o.name),
    tags: [...(o.isNext ? ["próximo"] : []), ...(o.optional ? ["opcional"] : [])],
    exercises: o.exercises.map((e, i) => ({
      id: e._id ?? `${o.workoutId}-${i}`,
      name: e.name,
      series: plannedSeriesLabel(e),
    })),
  }));
}
