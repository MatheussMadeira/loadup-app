"use client";

import { useQuery } from "@tanstack/react-query";

import { insightsService } from "@/services/insightsService";

export const QUEUE_KEY = ["program", "queue"] as const;
export const CYCLE_KEY = ["program", "cycle"] as const;
export const WEEK_KEY = ["program", "week"] as const;

/** Só com o programa ativo (fora dele a API responde PROGRAM_NOT_ACTIVE). */
export function useQueue(enabled: boolean) {
  return useQuery({ queryKey: QUEUE_KEY, queryFn: () => insightsService.getQueue(), enabled });
}

export function useCycle(enabled: boolean) {
  return useQuery({ queryKey: CYCLE_KEY, queryFn: () => insightsService.getCycle(), enabled });
}

export function useWeekSummary() {
  return useQuery({ queryKey: WEEK_KEY, queryFn: () => insightsService.getWeek() });
}

export function useHistory(from?: string, to?: string) {
  return useQuery({
    queryKey: ["history", from ?? "", to ?? ""],
    queryFn: () => insightsService.getHistory(from, to),
  });
}

export function useExerciseProgress(exerciseId: string | null) {
  return useQuery({
    queryKey: ["progress", exerciseId],
    queryFn: () => insightsService.getProgress(exerciseId!),
    enabled: !!exerciseId,
  });
}

export function useWeeklySets() {
  return useQuery({ queryKey: ["progress", "weekly-sets"], queryFn: () => insightsService.getWeeklySets() });
}
