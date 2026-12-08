import { rawApiClient } from "@/lib/apiClient";
import type {
  ApiWorkout,
  ApiWorkoutExercise,
  ReplaceExercisePayload,
  UpdateWorkoutExercisePayload,
  WorkoutExercisePayload,
} from "@/types/workoutEditor";

/** Treinos do programa (edição). Tudo pela camada de serviço da API (/workouts). */
export const workoutService = {
  get(workoutId: string): Promise<ApiWorkout> {
    return rawApiClient.get(`/workouts/${workoutId}`);
  },

  create(payload: { name: string; label?: string }): Promise<ApiWorkout> {
    return rawApiClient.post("/workouts", { ...payload, exercises: [] });
  },

  update(workoutId: string, payload: { name?: string; label?: string; exerciseOrder?: string[] }): Promise<ApiWorkout> {
    return rawApiClient.patch(`/workouts/${workoutId}`, payload);
  },

  /** Tira o treino da fila, dos opcionais e das regras antes de apagar. */
  remove(workoutId: string): Promise<{ deleted: true }> {
    return rawApiClient.delete(`/workouts/${workoutId}?detach=true`);
  },

  addExercise(workoutId: string, payload: WorkoutExercisePayload): Promise<{ workout: ApiWorkout; exercise: ApiWorkoutExercise }> {
    return rawApiClient.post(`/workouts/${workoutId}/exercises`, payload);
  },

  updateExercise(workoutId: string, exerciseId: string, payload: UpdateWorkoutExercisePayload): Promise<ApiWorkout> {
    return rawApiClient.patch(`/workouts/${workoutId}/exercises/${exerciseId}`, payload);
  },

  removeExercise(workoutId: string, exerciseId: string): Promise<ApiWorkout> {
    return rawApiClient.delete(`/workouts/${workoutId}/exercises/${exerciseId}`);
  },

  /** Troca mantendo séries e posição; o histórico do antigo fica guardado. */
  replaceExercise(
    workoutId: string,
    exerciseId: string,
    payload: ReplaceExercisePayload,
  ): Promise<{ workout: ApiWorkout; exercise: ApiWorkoutExercise }> {
    return rawApiClient.post(`/workouts/${workoutId}/exercises/${exerciseId}/replace`, payload);
  },

  /** Cada dia de treino da ficha semanal vira um treino, na ordem da ficha. */
  fromSheet(): Promise<ApiWorkout[]> {
    return rawApiClient.post("/workouts/from-sheet");
  },
};
