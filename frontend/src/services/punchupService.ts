import { apiClient } from "@/lib/apiClient";
import {
  CompletePunchupPayload,
  GymBoxingPayload,
  GymBoxingResult,
  PunchupCompletion,
  PunchupContent,
  PunchupHistory,
  PunchupPain,
  PunchupPrecheck,
  PunchupProgress,
  PunchupSettings,
  PunchupLevel,
  RoundTemplate,
  RoundTemplateInput,
  SessionChoice,
} from "@/types/punchup";

export type PunchupSettingsInput = Partial<PunchupSettings> & { level?: PunchupLevel };

export const punchupService = {
  getContent(): Promise<PunchupContent> {
    // v=2: tipos de segmento da P4 (footwork, defense), biblioteca e cadência.
    return apiClient.get("/punchup/content?v=2");
  },

  getProgress(): Promise<PunchupProgress> {
    return apiClient.get("/punchup/progress");
  },

  getPrecheck(slug: string, short: boolean): Promise<PunchupPrecheck> {
    return apiClient.get(`/punchup/precheck?slug=${encodeURIComponent(slug)}&short=${short}`);
  },

  getHistory(from?: string, to?: string): Promise<PunchupHistory> {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const qs = params.toString();
    return apiClient.get(`/punchup/history${qs ? `?${qs}` : ""}`);
  },

  updateSettings(input: PunchupSettingsInput): Promise<PunchupProgress> {
    return apiClient.patch("/punchup/settings", input);
  },

  /** Idempotentes pelo clientId da sessão (fila offline). */
  startSession(clientId: string, choice: SessionChoice): Promise<unknown> {
    return apiClient.post("/punchup/sessions", { clientId, ...choice }, { idempotent: true });
  },

  reportPain(clientId: string, pain: PunchupPain): Promise<unknown> {
    return apiClient.post(`/punchup/sessions/${encodeURIComponent(clientId)}/pain`, pain, { idempotent: true });
  },

  completeSession(clientId: string, payload: CompletePunchupPayload): Promise<PunchupCompletion> {
    return apiClient.post(`/punchup/sessions/${encodeURIComponent(clientId)}/complete`, payload, { idempotent: true });
  },

  /** Um registro por dia (o último vale): repetir é seguro. */
  logGym(payload: GymBoxingPayload): Promise<GymBoxingResult> {
    return apiClient.post("/punchup/gym", payload, { idempotent: true });
  },

  upsertTemplate(templateId: string, input: RoundTemplateInput): Promise<RoundTemplate> {
    return apiClient.put(`/punchup/round-templates/${encodeURIComponent(templateId)}`, input);
  },

  updateSession(slug: string, input: { blocks?: unknown[]; reset?: boolean }): Promise<unknown> {
    return apiClient.patch(`/punchup/content/sessions/${encodeURIComponent(slug)}`, input);
  },
};
