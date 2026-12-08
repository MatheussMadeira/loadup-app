/**
 * Treino como a API manda, sem a conversão para os tipos de série antigos:
 * é o que o editor de treinos do programa lê e grava.
 */

export type { SeriesType as ApiSeriesType } from "./trainingSheet";
import type { SeriesType as ApiSeriesType } from "./trainingSheet";

export type MeasureType = "load_reps" | "bodyweight_reps" | "time" | "distance";

export interface ApiSeries {
  type: ApiSeriesType;
  order?: number;
  repsMin?: number;
  repsMax?: number;
  durationSec?: number;
  distanceM?: number;
  perSide?: boolean;
  rirTarget?: number;
  restTime?: number;
  suggestedWeight?: number | null;
}

export interface ApiWorkoutExercise {
  _id: string;
  name: string;
  muscleGroup: string;
  exerciseId?: string | null;
  series: ApiSeries[];
  order?: number;
  groupId?: string;
  rounds?: number;
  restBetweenRoundsSec?: number;
  measureType?: MeasureType;
  perSide?: boolean;
  isMain?: boolean;
  increment?: number;
  tip?: string;
  videoUrl?: string;
}

export interface ApiWorkout {
  _id: string;
  name: string;
  label?: string;
  notes?: string;
  exercises: ApiWorkoutExercise[];
}

/** Série no formato de entrada da API ({ type, reps, load, rir, restSec }). */
export interface WorkoutSetPayload {
  type: ApiSeriesType;
  repsMin?: number;
  repsMax?: number;
  load?: number;
  rir?: number;
  restSec?: number;
  durationSec?: number;
  distanceM?: number;
  perSide?: boolean;
}

export interface WorkoutExercisePayload {
  exercise?: string;
  exerciseId?: string;
  muscleGroup?: string;
  sets: WorkoutSetPayload[];
  groupId?: string;
  rounds?: number;
  restBetweenRoundsSec?: number;
  measureType?: MeasureType;
  perSide?: boolean;
  isMain?: boolean;
  tip?: string;
  videoUrl?: string;
}

export type UpdateWorkoutExercisePayload = Omit<WorkoutExercisePayload, "exercise" | "exerciseId" | "videoUrl">;

export interface ReplaceExercisePayload {
  exercise?: string;
  exerciseId?: string;
  muscleGroup?: string;
}
