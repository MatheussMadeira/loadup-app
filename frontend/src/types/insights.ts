/** Respostas da camada de domínio usadas pelas telas da fase R (ver docs/domain-service.md). */

export interface CycleInfo {
  cycle: number;
  week: number;
  cycleWeeks: number;
  started: boolean;
  rirMin: number | null;
  rirMax: number | null;
  volumeMultiplier: number;
  deload: boolean;
  deloadWeek: number | null;
  /** Antigo (semana por dias): a API agora manda null. */
  daysUntilDeload: number | null;
  /** Treinos da fila até o deload (0 = estamos nele; null = sem deload). Ausente em API antiga. */
  sessionsUntilDeload?: number | null;
  /** Treinos da fila feitos nesta semana do programa e quantos ela tem (uma volta da fila). */
  weekSessionsDone?: number;
  weekSessions?: number;
  incrementMain: boolean;
  weekStart: string;
  label: string;
}

export type QueueState = "done" | "next" | "blocked" | "optional" | "pending";

export interface QueueItem {
  workoutId: string;
  name: string;
  label: string;
  optional: boolean;
  state: QueueState;
  doneThisWeek: boolean;
  lastDoneAt: string | null;
  blockedUntil: string | null;
  reason: string | null;
}

export interface ProgramQueue extends CycleInfo {
  queue: QueueItem[];
}

export interface WeekDay {
  day: string;
  weekday: "seg" | "ter" | "qua" | "qui" | "sex" | "sáb" | "dom";
  today: boolean;
  future: boolean;
  sessions: Array<{ sessionId: string; workoutId: string | null; name: string | null; label: string | null; status: string }>;
  boxing: boolean;
  free: boolean;
}

export interface WeekSummary {
  weekStart: string;
  weekEnd: string;
  target: number;
  done: number;
  remaining: number;
  boxingDays: number;
  freeDays: number;
  days: WeekDay[];
}

export interface HistorySession {
  _id: string;
  date: string;
  day: string;
  status: "partial" | "active" | "completed";
  workoutId: string | null;
  workoutName: string | null;
  dayOfWeek: string;
  program: { cycle: number; week: number; rirMin: number | null; rirMax: number | null; volumeMultiplier: number; deload: boolean } | null;
  ratings: { effort?: number; sleep?: number; boxing?: number } | null;
  activeSeconds: number;
  completedAt: string | null;
  totalSets: number;
  totalVolume: number;
  exercises: Array<{ name: string; exerciseId?: string | null; sets?: Array<{ type: string; weight?: number; reps?: number }> | number }>;
}

export interface History {
  from: string;
  to: string;
  totals: { sessions: number; sets: number; volume: number };
  sessions: HistorySession[];
  /** Atividades do período (boxe). */
  activities?: Array<{ _id: string; date: string; day: string; type: string }>;
}

export interface ProgressPoint {
  sessionId: string;
  date: string;
  day: string;
  workoutName: string | null;
  deload: boolean;
  cycle: number | null;
  week: number | null;
  cycleLabel: string | null;
  sets: number;
  workSets: number;
  bestSet: { weight: number; reps: number; rirActual?: number } | null;
  e1rm: number | null;
  volume: number;
  maxDurationSec?: number;
  totalDistanceM?: number;
}

export interface ExerciseProgress {
  exercise: { _id: string; name: string; muscleGroup?: string };
  totalSessions: number;
  personalRecord: { weight: number; reps: number; date: string } | null;
  bestE1rm: { e1rm: number; date: string } | null;
  sessions: ProgressPoint[];
}

export interface WeeklySets {
  weekStart: string;
  weekEnd: string;
  target: { min: number; max: number };
  muscles: Array<{ muscleGroup: string; sets: number; status: "below" | "within" | "above" }>;
}
