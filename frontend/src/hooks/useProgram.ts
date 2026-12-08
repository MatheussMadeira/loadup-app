"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { todayIso } from "@/lib/formatDate";
import { localSessionId } from "@/lib/localSession";
import { RecordQueuedError, RecordRejectedError } from "@/lib/offlineQueue";
import { buildLocalSession } from "@/lib/program";
import { newClientId, recordQueue } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { programService } from "@/services/programService";
import {
  ProgramNext,
  ProgramOption,
  StartProgramSessionResponse,
  TrainingSession,
  UpsertProgramPayload,
} from "@/types";

import { mergePending, TODAY_KEY } from "./useSession";

export const PROGRAM_KEY = ["program"] as const;
export const PROGRAM_NEXT_KEY = ["program", "next"] as const;
export const WORKOUTS_KEY = ["workouts"] as const;

/**
 * O programa e o /program/next ficam no cache persistido por uma semana (o
 * padrão de 5 min tiraria do IndexedDB): é com eles que a tela abre dentro da
 * academia, sem sinal.
 */
const OFFLINE_GC_MS = 7 * 24 * 60 * 60_000;

export function useProgram() {
  return useQuery({
    queryKey: PROGRAM_KEY,
    queryFn: async () => (await programService.getProgram()).program,
    gcTime: OFFLINE_GC_MS,
  });
}

/** Só chame com o programa ativo: a API responde 400 PROGRAM_NOT_ACTIVE fora dele. */
export function useProgramNext(enabled: boolean) {
  return useQuery({
    queryKey: PROGRAM_NEXT_KEY,
    queryFn: () => programService.getNext(),
    enabled,
    gcTime: OFFLINE_GC_MS,
  });
}

export function useWorkouts(enabled = true) {
  return useQuery({
    queryKey: WORKOUTS_KEY,
    queryFn: () => programService.listWorkouts(),
    enabled,
  });
}

function invalidateProgram(qc: ReturnType<typeof useQueryClient>) {
  return qc.invalidateQueries({ queryKey: PROGRAM_KEY });
}

export function useUpsertProgram() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertProgramPayload) => programService.upsertProgram(payload),
    onSuccess: (program) => {
      qc.setQueryData(PROGRAM_KEY, program);
      void invalidateProgram(qc);
    },
  });
}

export function useSetProgramActive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (active: boolean) => programService.setActive(active),
    onSuccess: (program) => {
      qc.setQueryData(PROGRAM_KEY, program);
      if (!program.active) qc.removeQueries({ queryKey: PROGRAM_NEXT_KEY });
      void invalidateProgram(qc);
    },
  });
}

export type StartProgramOutcome =
  | { kind: "started"; data: StartProgramSessionResponse }
  /** Sem rede: o início ficou na fila; a sessão local já está no cache. */
  | { kind: "queued"; session: TrainingSession };

/**
 * Início da sessão do programa pela fila offline. O clientId deixa o reenvio
 * idempotente no backend. Sem rede, a sessão local (id "local:…") entra no
 * cache de hoje e o treino segue; as séries vão para a fila com esse id e são
 * reescritas quando o início for aceito.
 */
export function useStartProgramSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      option,
      next,
    }: {
      option: Pick<ProgramOption, "workoutId" | "name">;
      next?: ProgramNext;
    }): Promise<StartProgramOutcome> => {
      const userId = tokenStorage.getUserId();
      if (!userId) throw new Error("Sessão expirada. Entre de novo.");
      const clientId = newClientId();
      const date = todayIso();
      const program = next
        ? {
            cycle: next.cycle,
            week: next.week,
            rirMin: next.rirMin,
            rirMax: next.rirMax,
            volumeMultiplier: next.volumeMultiplier,
            deload: next.deload,
          }
        : undefined;
      const item = {
        kind: "start" as const,
        clientId,
        sessionId: localSessionId(clientId),
        userId,
        payload: { workoutId: option.workoutId, workoutName: option.name, date, program },
        createdAt: Date.now(),
        attempts: 0,
      };
      try {
        const data = (await recordQueue.submit(item)) as StartProgramSessionResponse;
        return { kind: "started", data };
      } catch (error) {
        if (error instanceof RecordQueuedError) {
          return {
            kind: "queued",
            session: buildLocalSession({
              clientId,
              userId,
              date,
              workoutId: option.workoutId,
              workoutName: option.name,
              program,
              createdAt: item.createdAt,
            }),
          };
        }
        // Recusa definitiva (ex.: 409 ALREADY_TRAINED_TODAY): o ApiError com code.
        if (error instanceof RecordRejectedError) throw error.cause;
        throw error;
      }
    },
    onSuccess: async (outcome) => {
      if (outcome.kind === "started") {
        qc.setQueryData(TODAY_KEY, await mergePending(outcome.data.session));
        void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
        return;
      }
      qc.setQueryData(TODAY_KEY, outcome.session);
    },
  });
}

/** Marca o boxe de hoje no /program/next em cache (o aviso boxing_today). */
function withBoxingToday(next: ProgramNext | undefined, on: boolean): ProgramNext | undefined {
  if (!next) return next;
  const others = next.warnings.filter((w) => w.code !== "boxing_today");
  return {
    ...next,
    warnings: on
      ? [...others, { code: "boxing_today", message: "Boxe registrado hoje" }]
      : others,
  };
}

/**
 * "Fiz boxe hoje": também pela fila (o registro é idempotente por dia no
 * backend), para funcionar sem sinal. O aviso aparece na hora.
 */
export function useLogBoxing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<"sent" | "queued"> => {
      const userId = tokenStorage.getUserId();
      if (!userId) throw new Error("Sessão expirada. Entre de novo.");
      const date = todayIso();
      try {
        await recordQueue.submit({
          kind: "activity",
          clientId: `boxing-${date}`,
          sessionId: "",
          userId,
          payload: { type: "boxing", date },
          createdAt: Date.now(),
          attempts: 0,
        });
        return "sent";
      } catch (error) {
        if (error instanceof RecordQueuedError) return "queued";
        if (error instanceof RecordRejectedError) throw error.cause;
        throw error;
      }
    },
    onMutate: () => {
      const prev = qc.getQueryData<ProgramNext>(PROGRAM_NEXT_KEY);
      qc.setQueryData(PROGRAM_NEXT_KEY, withBoxingToday(prev, true));
      return { prev };
    },
    onError: (_err, _vars, context) => {
      qc.setQueryData(PROGRAM_NEXT_KEY, context?.prev);
    },
    onSuccess: (outcome) => {
      if (outcome === "sent") void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
    },
  });
}

/** Desfaz o boxe de hoje (precisa de rede: busca o registro e apaga). */
export function useUndoBoxing() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const today = todayIso();
      const userId = tokenStorage.getUserId();
      // Ainda na fila: basta tirar de lá.
      if (userId) await recordQueue.remove(`boxing-${today}`);
      const activities = await programService.listActivities(today, today);
      await Promise.all(
        activities.filter((a) => a.type === "boxing").map((a) => programService.deleteActivity(a._id)),
      );
    },
    onSuccess: () => {
      qc.setQueryData(
        PROGRAM_NEXT_KEY,
        withBoxingToday(qc.getQueryData<ProgramNext>(PROGRAM_NEXT_KEY), false),
      );
      void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
    },
  });
}
