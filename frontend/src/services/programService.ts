import { apiClient } from "@/lib/apiClient";
import {
  Activity,
  Program,
  ProgramNext,
  SessionRatings,
  StartProgramSessionResponse,
  TrainingSession,
  UpsertProgramPayload,
  Workout,
} from "@/types";

export const programService = {
  getProgram(): Promise<{ program: Program | null }> {
    return apiClient.get("/program");
  },

  upsertProgram(payload: UpsertProgramPayload): Promise<Program> {
    return apiClient.put("/program", payload);
  },

  setActive(active: boolean): Promise<Program> {
    return apiClient.patch("/program/active", { active });
  },

  getNext(): Promise<ProgramNext> {
    return apiClient.get("/program/next");
  },

  /** Idempotente pelo clientId (fila offline): o reenvio devolve a mesma sessão. */
  startSession(payload: { workoutId: string; clientId: string; date: string }): Promise<StartProgramSessionResponse> {
    return apiClient.post("/program/sessions", payload, { idempotent: true });
  },

  listWorkouts(): Promise<Workout[]> {
    return apiClient.get("/workouts");
  },

  /** Idempotente no backend (um registro por tipo e dia). */
  logActivity(payload: { type: "boxing"; date?: string }): Promise<Activity> {
    return apiClient.post("/activities", payload, { idempotent: true });
  },

  listActivities(from?: string, to?: string): Promise<Activity[]> {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const qs = params.toString();
    return apiClient.get(`/activities${qs ? `?${qs}` : ""}`);
  },

  deleteActivity(id: string): Promise<{ deleted: true }> {
    return apiClient.delete(`/activities/${id}`);
  },

  rateSession(sessionId: string, ratings: SessionRatings): Promise<TrainingSession> {
    return apiClient.patch(`/training-sessions/${sessionId}/ratings`, ratings);
  },

  setWorkoutSuggestedWeight(
    workoutId: string,
    exerciseId: string,
    updates: Array<{ seriesOrder: number; suggestedWeight: number | null }>,
    markAsNew = false,
  ): Promise<Workout> {
    return apiClient.patch(`/workouts/${workoutId}/exercises/${exerciseId}/suggested-weight`, {
      updates,
      markAsNew,
    });
  },
};
