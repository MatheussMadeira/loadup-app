"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { workoutService } from "@/services/workoutService";
import type {
  ApiWorkout,
  ReplaceExercisePayload,
  UpdateWorkoutExercisePayload,
  WorkoutExercisePayload,
} from "@/types/workoutEditor";

import { PROGRAM_KEY, WORKOUTS_KEY } from "./useProgram";

export const workoutKey = (id: string) => ["workout-editor", id] as const;

/** Treino com os tipos de série reais, para o editor. */
export function useEditableWorkout(workoutId: string) {
  return useQuery({
    queryKey: workoutKey(workoutId),
    queryFn: () => workoutService.get(workoutId),
    enabled: !!workoutId,
  });
}

/** Depois de mudar um treino: a lista, o programa e o próximo treino (com o deload aplicado) refazem. */
function refreshAfterChange(qc: ReturnType<typeof useQueryClient>, workout?: ApiWorkout) {
  if (workout) qc.setQueryData(workoutKey(workout._id), workout);
  void qc.invalidateQueries({ queryKey: WORKOUTS_KEY });
  void qc.invalidateQueries({ queryKey: PROGRAM_KEY });
}

export function useWorkoutMutations(workoutId: string) {
  const qc = useQueryClient();
  const onWorkout = (workout: ApiWorkout) => refreshAfterChange(qc, workout);

  return {
    update: useMutation({
      mutationFn: (payload: { name?: string; label?: string; exerciseOrder?: string[] }) =>
        workoutService.update(workoutId, payload),
      onSuccess: onWorkout,
    }),
    addExercise: useMutation({
      mutationFn: (payload: WorkoutExercisePayload) => workoutService.addExercise(workoutId, payload),
      onSuccess: (res) => onWorkout(res.workout),
    }),
    updateExercise: useMutation({
      mutationFn: ({ exerciseId, payload }: { exerciseId: string; payload: UpdateWorkoutExercisePayload }) =>
        workoutService.updateExercise(workoutId, exerciseId, payload),
      onSuccess: onWorkout,
    }),
    removeExercise: useMutation({
      mutationFn: (exerciseId: string) => workoutService.removeExercise(workoutId, exerciseId),
      onSuccess: onWorkout,
    }),
    replaceExercise: useMutation({
      mutationFn: ({ exerciseId, payload }: { exerciseId: string; payload: ReplaceExercisePayload }) =>
        workoutService.replaceExercise(workoutId, exerciseId, payload),
      onSuccess: (res) => onWorkout(res.workout),
    }),
    remove: useMutation({
      mutationFn: () => workoutService.remove(workoutId),
      onSuccess: () => {
        qc.removeQueries({ queryKey: workoutKey(workoutId) });
        refreshAfterChange(qc);
      },
    }),
  };
}

export function useCreateWorkout() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; label?: string }) => workoutService.create(payload),
    onSuccess: (workout) => refreshAfterChange(qc, workout),
  });
}

export function useWorkoutsFromSheet() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => workoutService.fromSheet(),
    onSuccess: (workouts) => {
      workouts.forEach((w) => qc.setQueryData(workoutKey(w._id), w));
      refreshAfterChange(qc);
    },
  });
}
