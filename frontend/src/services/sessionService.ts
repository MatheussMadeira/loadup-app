import { apiClient } from "@/lib/apiClient";
import {
  AddRecordPayload,
  AddRecordResponse,
  CompleteSessionPayload,
  CompleteSessionResponse,
  TrainingSession,
  UpdateRecordPayload,
} from "@/types";

export const sessionService = {
  getTodaySession(): Promise<TrainingSession> {
    return apiClient.get<TrainingSession>("/training-sessions/today");
  },

  createSession(date: string): Promise<TrainingSession> {
    return apiClient.post<TrainingSession>("/training-sessions", { date });
  },

  addRecord(
    sessionId: string,
    payload: AddRecordPayload,
  ): Promise<AddRecordResponse> {
    // Idempotente pelo clientId: pode repetir no cold start.
    return apiClient.post<AddRecordResponse>(
      `/training-sessions/${sessionId}/records`,
      payload,
      { idempotent: !!payload.clientId },
    );
  },

  /**
   * Edição pela fila offline: a série é achada pelo clientId (uma série feita
   * sem rede ainda não tem _id do servidor). Idempotente: o mesmo valor.
   */
  updateRecordByClientId(
    sessionId: string,
    clientId: string,
    payload: UpdateRecordPayload,
  ): Promise<TrainingSession> {
    return apiClient.patch<TrainingSession>(
      `/training-sessions/${sessionId}/records/by-client/${encodeURIComponent(clientId)}`,
      payload,
      { idempotent: true },
    );
  },

  updateRecord(
    sessionId: string,
    recordId: string,
    payload: UpdateRecordPayload,
  ): Promise<TrainingSession> {
    return apiClient.patch<TrainingSession>(
      `/training-sessions/${sessionId}/records/${recordId}`,
      payload,
    );
  },

  deleteRecord(sessionId: string, recordId: string): Promise<TrainingSession> {
    return apiClient.delete<TrainingSession>(
      `/training-sessions/${sessionId}/records/${recordId}`,
    );
  },

  completeSession(
    sessionId: string,
    payload: CompleteSessionPayload,
  ): Promise<CompleteSessionResponse> {
    // Idempotente no backend (concluir de novo não reprocessa).
    return apiClient.patch<CompleteSessionResponse>(
      `/training-sessions/${sessionId}/complete`,
      payload,
      { idempotent: true },
    );
  },

  startSession(sessionId: string): Promise<TrainingSession> {
    return apiClient.patch<TrainingSession>(
      `/training-sessions/${sessionId}/start`,
      {},
    );
  },

  pauseSession(sessionId: string): Promise<TrainingSession> {
    return apiClient.patch<TrainingSession>(
      `/training-sessions/${sessionId}/pause`,
      {},
    );
  },
};
