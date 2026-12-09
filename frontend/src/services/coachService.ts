import { apiClient } from "@/lib/apiClient";
import { createSseParser } from "@/lib/coach";
import type { CoachChatInput, CoachEvent, CoachMessage, CoachProposal, CoachStatus } from "@/types/coach";

/** Coach com IA (fase 4): /ai na API. A chave do provedor fica só no servidor. */
export const coachService = {
  status: () => apiClient.get<CoachStatus>("/ai/status"),
  messages: (limit = 30) => apiClient.get<CoachMessage[]>(`/ai/messages?limit=${limit}`),
  clear: () => apiClient.delete<{ deleted: number }>("/ai/messages"),
  confirm: (proposalId: string) => apiClient.post<{ proposal: CoachProposal }>(`/ai/proposals/${proposalId}/confirm`, {}),
  keep: (proposalId: string) => apiClient.post<{ proposal: CoachProposal }>(`/ai/proposals/${proposalId}/keep`, {}),

  /** Manda a pergunta e entrega cada evento do stream em onEvent. */
  async chat(input: CoachChatInput, onEvent: (event: CoachEvent) => void, signal: AbortSignal): Promise<void> {
    const response = await apiClient.openStream("/ai/chat", input, signal);
    if (!response.body) throw new Error("Resposta sem corpo");
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    const parser = createSseParser(onEvent);
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        parser.feed(decoder.decode(value, { stream: true }));
      }
      parser.feed(decoder.decode());
      parser.end();
    } finally {
      reader.releaseLock();
    }
  },
};
