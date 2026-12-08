import { apiClient } from "@/lib/apiClient";
import type { CycleInfo, ExerciseProgress, History, ProgramQueue, WeeklySets, WeekSummary } from "@/types/insights";

const qs = (params: Record<string, string | undefined>) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => v && search.set(k, v));
  const s = search.toString();
  return s ? `?${s}` : "";
};

/** Leituras da camada de domínio para Início, Fila e Progresso (fase R). */
export const insightsService = {
  getQueue(): Promise<ProgramQueue> {
    return apiClient.get("/program/queue");
  },
  getCycle(): Promise<CycleInfo> {
    return apiClient.get("/program/cycle");
  },
  /** Funciona sem programa (meta padrão 3). */
  getWeek(date?: string): Promise<WeekSummary> {
    return apiClient.get(`/program/week${qs({ date })}`);
  },
  getHistory(from?: string, to?: string): Promise<History> {
    return apiClient.get(`/history${qs({ from, to })}`);
  },
  getProgress(exerciseId: string): Promise<ExerciseProgress> {
    return apiClient.get(`/progress/${encodeURIComponent(exerciseId)}`);
  },
  getWeeklySets(week?: string): Promise<WeeklySets> {
    return apiClient.get(`/progress/weekly-sets${qs({ week })}`);
  },
};
