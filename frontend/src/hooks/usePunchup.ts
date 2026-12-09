"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { RecordQueuedError } from "@/lib/offlineQueue";
import { newClientId, punchupQueueId, recordQueue } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { punchupService, PunchupSettingsInput } from "@/services/punchupService";
import type {
  CompletePunchupPayload,
  GymBoxingPayload,
  GymBoxingResult,
  PunchupCompletion,
  PunchupPain,
  PunchupProgress,
  RoundTemplateInput,
  SessionChoice,
} from "@/types/punchup";

export const PUNCHUP_KEY = ["punchup"] as const;
/** "v2": o cache do formato da P2 (sem biblioteca) não é reaproveitado. */
export const PUNCHUP_CONTENT_KEY = ["punchup", "content", "v2"] as const;
export const PUNCHUP_PROGRESS_KEY = ["punchup", "progress"] as const;
export const punchupPrecheckKey = (slug: string, short: boolean) => ["punchup", "precheck", slug, short] as const;

/** Conteúdo para treinar offline (sessões, modelos, glossário): fica no IndexedDB pelo persister. */
export function usePunchupContent() {
  return useQuery({
    queryKey: PUNCHUP_CONTENT_KEY,
    queryFn: () => punchupService.getContent(),
    staleTime: 10 * 60_000,
  });
}

export function usePunchupProgress(enabled = true) {
  return useQuery({
    queryKey: PUNCHUP_PROGRESS_KEY,
    queryFn: () => punchupService.getProgress(),
    enabled,
  });
}

export function usePunchupPrecheck(slug: string | null, short: boolean) {
  return useQuery({
    queryKey: punchupPrecheckKey(slug ?? "", short),
    queryFn: () => punchupService.getPrecheck(slug!, short),
    enabled: !!slug,
    retry: 0,
  });
}

export function useUpdatePunchupSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PunchupSettingsInput) => punchupService.updateSettings(input),
    onMutate: async (input) => {
      // Otimista: a tela de Configurações responde na hora.
      await qc.cancelQueries({ queryKey: PUNCHUP_PROGRESS_KEY });
      const prev = qc.getQueryData<PunchupProgress>(PUNCHUP_PROGRESS_KEY);
      if (prev) {
        const { level, ...settings } = input;
        qc.setQueryData<PunchupProgress>(PUNCHUP_PROGRESS_KEY, {
          ...prev,
          ...(level && { level }),
          settings: { ...prev.settings, ...settings },
        });
      }
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(PUNCHUP_PROGRESS_KEY, ctx.prev);
    },
    onSuccess: (progress) => qc.setQueryData(PUNCHUP_PROGRESS_KEY, progress),
  });
}

function userId(): string {
  const id = tokenStorage.getUserId();
  if (!id) throw new Error("Sessão expirada");
  return id;
}

/** Início da sessão pela fila (sem rede fica guardado; o treino segue no aparelho). */
export function queuePunchupStart(sessionClientId: string, choice: SessionChoice) {
  return recordQueue.enqueue({
    kind: "punchup",
    clientId: punchupQueueId("start", sessionClientId),
    sessionId: `punchup-${sessionClientId}`,
    userId: userId(),
    payload: { op: "start", sessionClientId, choice },
    createdAt: Date.now(),
    attempts: 0,
  });
}

export function queuePunchupPain(sessionClientId: string, pain: PunchupPain) {
  return recordQueue.enqueue({
    kind: "punchup",
    // Um item por desfecho: "desconforto" e depois "parou" vão os dois.
    clientId: `${punchupQueueId("pain", sessionClientId)}-${pain.outcome}`,
    sessionId: `punchup-${sessionClientId}`,
    userId: userId(),
    payload: { op: "pain", sessionClientId, pain },
    createdAt: Date.now(),
    attempts: 0,
  });
}

/** Envia a fila depois de enfileirar (sem esperar). */
export function drainSoon() {
  const id = tokenStorage.getUserId();
  if (id) void recordQueue.drain(id).catch(() => undefined);
}

export type PunchupCompleteOutcome =
  | { kind: "done"; result: PunchupCompletion }
  /** Sem rede: a conclusão ficou guardada; o XP é a estimativa do aparelho. */
  | { kind: "queued" };

export function useCompletePunchup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { sessionClientId: string; payload: CompletePunchupPayload }): Promise<PunchupCompleteOutcome> => {
      try {
        const result = (await recordQueue.submit({
          kind: "punchup",
          clientId: punchupQueueId("complete", input.sessionClientId),
          sessionId: `punchup-${input.sessionClientId}`,
          userId: userId(),
          payload: { op: "complete", sessionClientId: input.sessionClientId, payload: input.payload },
          createdAt: Date.now(),
          attempts: 0,
        })) as PunchupCompletion;
        return { kind: "done", result };
      } catch (error) {
        if (error instanceof RecordQueuedError) return { kind: "queued" };
        throw error;
      }
    },
    onSuccess: (outcome) => {
      if (outcome.kind === "done") qc.setQueryData(PUNCHUP_PROGRESS_KEY, outcome.result.progress);
      void qc.invalidateQueries({ queryKey: ["program", "next"] });
    },
  });
}

export type GymOutcome = { kind: "done"; result: GymBoxingResult } | { kind: "queued" };

export function useLogGymBoxing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: GymBoxingPayload): Promise<GymOutcome> => {
      try {
        const result = (await recordQueue.submit({
          kind: "punchup",
          clientId: `pu-gym-${newClientId()}`,
          sessionId: "punchup-gym",
          userId: userId(),
          payload: { op: "gym", payload },
          createdAt: Date.now(),
          attempts: 0,
        })) as GymBoxingResult;
        return { kind: "done", result };
      } catch (error) {
        if (error instanceof RecordQueuedError) return { kind: "queued" };
        throw error;
      }
    },
    onSuccess: (outcome) => {
      if (outcome.kind === "done") qc.setQueryData(PUNCHUP_PROGRESS_KEY, outcome.result.progress);
      void qc.invalidateQueries({ queryKey: ["program", "next"] });
    },
  });
}

/** Editor de round: salva o modelo e aplica aos rounds escolhidos da sessão. */
export function useSaveRoundTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { templateId: string; template: RoundTemplateInput; slug?: string; blocks?: unknown[] }) => {
      await punchupService.upsertTemplate(input.templateId, input.template);
      if (input.slug && input.blocks) await punchupService.updateSession(input.slug, { blocks: input.blocks });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: PUNCHUP_CONTENT_KEY }),
  });
}
