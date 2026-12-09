export type DayOfWeek =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export type DayType = "training" | "rest";

/** Tipos de série da API (fase 2e). */
export type SeriesType = "warmup" | "adaptation" | "work" | "drop" | "failure";

export type MuscleGroup =
  | "Peito"
  | "Tríceps"
  | "Costas"
  | "Bíceps"
  | "Ombros"
  | "Abdômen"
  | "Perna"
  | "Glúteo"
  | "Trapézio"
  | "Antebraço"
  | "Panturrilha";

export interface Series {
  type: SeriesType;
  /** Ausente numa série só de tempo ou distância (modo programa). */
  repsMin: number;
  repsMax: number;
  restTime?: number;
  order?: number;
  /** Fase 2: série por tempo (s), por distância (m), por lado, RIR alvo. */
  durationSec?: number;
  distanceM?: number;
  perSide?: boolean;
  rirTarget?: number;
  suggestedWeight?: number | null;
  suggestedReps?: number | null;
  suggestedRestTime?: number | null;
  suggestedWeightIsNew?: boolean;
}

export interface Exercise {
  _id: string;
  name: string;
  muscleGroup: MuscleGroup;
  series: Series[];
  videoUrl?: string;
  tip?: string;
  /** Fase 2: id no catálogo; circuito (groupId + voltas). */
  exerciseId?: string | null;
  groupId?: string;
  rounds?: number;
  /** Fase 2e: incremento de progressão do exercício no treino (kg na carga). Vazio: passo pelo nome. */
  increment?: number | null;
  measureType?: "load_reps" | "bodyweight_reps" | "time" | "distance";
}

export interface TrainingDay {
  dayOfWeek: DayOfWeek;
  status: DayType;
  exercises: Exercise[];
}

export interface TrainingSheet {
  _id: string;
  userId: string;
  days: TrainingDay[];
  createdAt: string;
  updatedAt: string;
}

/** Série da ficha: por repetições (repsMin/repsMax) ou por tempo (durationSec). */
export interface SeriesPayload {
  type: SeriesType;
  repsMin?: number;
  repsMax?: number;
  durationSec?: number;
  restTime?: number;
}

/** Tipos de medida aceitos na ficha semanal. */
export type FichaMeasureType = "load_reps" | "bodyweight_reps" | "time";

export interface CreateExercisePayload {
  name: string;
  muscleGroup: MuscleGroup;
  series: SeriesPayload[];
  videoUrl?: string;
  tip?: string;
  measureType?: FichaMeasureType;
}

export interface UpdateExercisePayload {
  name?: string;
  muscleGroup?: MuscleGroup;
  series?: SeriesPayload[];
  videoUrl?: string;
  tip?: string;
  measureType?: FichaMeasureType;
}
