import type { Exercise } from "./trainingSheet";
import type { TrainingSession, SessionProgramContext } from "./trainingSession";

export interface ProgramWeek {
  week: number;
  rirMin: number | null;
  rirMax: number | null;
  volumeMultiplier: number;
}

/** Modo programa (opt-in): fila A → B → C, D opcional, ciclos de semanas. */
export interface Program {
  _id: string;
  active: boolean;
  name: string;
  startDate: string;
  cycleWeeks: number;
  weeks: ProgramWeek[];
  rotation: string[];
  optional: string[];
  restRules: Array<{ workoutIds: string[]; minHours: number }>;
  weeklySessionTarget?: number;
}

export type WorkoutExercise = Exercise & {
  order?: number;
  /** Com o volume da semana (deload): séries de trabalho planejadas e as originais. */
  plannedWorkingSets?: number;
  originalWorkingSets?: number;
  originalRounds?: number;
};

export interface Workout {
  _id: string;
  name: string;
  label?: string;
  notes?: string;
  exercises: WorkoutExercise[];
}

export type ProgramWarningCode =
  | "already_trained_today"
  | "boxing_today"
  | "min_gap"
  | "boxing_low_ratings";

export interface ProgramWarning {
  code: ProgramWarningCode;
  message: string;
  /** boxing_low_ratings: 1 = cortar o circuito; 2 = também os acessórios. */
  level?: 1 | 2;
  count?: number;
  /** min_gap */
  otherWorkoutId?: string;
  otherWorkoutName?: string;
  hoursSince?: number;
  minHours?: number;
}

export interface ProgramOption {
  workoutId: string;
  name: string;
  optional: boolean;
  isNext: boolean;
  lastDoneAt: string | null;
  exercises: WorkoutExercise[];
  warnings: ProgramWarning[];
}

export interface ProgramNext extends SessionProgramContext {
  program: { _id: string; name: string; startDate: string; cycleWeeks: number };
  started: boolean;
  label: string;
  next: ProgramOption | null;
  options: ProgramOption[];
  warnings: ProgramWarning[];
  todaySession: TrainingSession | null;
}

export interface Activity {
  _id: string;
  date: string;
  type: "boxing";
}

export interface UpsertProgramPayload {
  name?: string;
  startDate: string;
  rotation: string[];
  optional?: string[];
  restRules?: Array<{ workoutIds: string[]; minHours: number }>;
  active?: boolean;
  cycleWeeks?: number;
  weeks?: ProgramWeek[];
  weeklySessionTarget?: number;
}

export interface StartProgramSessionResponse extends SessionProgramContext {
  session: TrainingSession;
  workout: Workout;
  label: string;
}
