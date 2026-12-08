"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { RecordQueuedError } from "@/lib/offlineQueue";
import { newClientId, QueuedSet, recordQueue } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { sessionService } from "@/services/sessionService";
import {
  AddRecordPayload,
  CompleteSessionPayload,
  LoggedSet,
  TrainingSession,
  UpdateRecordPayload,
} from "@/types";

export const TODAY_KEY = ["training-sessions", "today"] as const;

function queuedToLoggedSet(item: QueuedSet): LoggedSet {
  return {
    ...item.payload,
    _id: `optimistic-${item.clientId}`,
    clientId: item.clientId,
  };
}

/**
 * Sessão de hoje com as séries ainda na fila offline por cima. Sem isso, um
 * refetch (foco, reconexão) apagaria da tela as séries que o servidor ainda
 * não recebeu.
 */
async function fetchTodayWithPending(): Promise<TrainingSession> {
  return mergePending(await sessionService.getTodaySession());
}

async function mergePending(session: TrainingSession): Promise<TrainingSession> {
  const userId = tokenStorage.getUserId();
  if (!userId) return session;
  const pending = (await recordQueue.list(userId)).filter(
    (i) => i.sessionId === session._id,
  );
  if (!pending.length) return session;
  const known = new Set(
    (session.records ?? []).map((r) => r.clientId).filter(Boolean),
  );
  const extra = pending.filter((i) => !known.has(i.clientId)).map(queuedToLoggedSet);
  return { ...session, records: [...(session.records ?? []), ...extra] };
}

export function useTodaySession() {
  return useQuery({
    queryKey: TODAY_KEY,
    queryFn: fetchTodayWithPending,
  });
}

/**
 * Leitura passiva do cache da sessão de hoje — não dispara fetch/criação
 * própria (`enabled: false`), só reage a atualizações feitas por outros
 * lugares que já chamam `useTodaySession()`. Para uso em componentes globais
 * (ex.: widgets de layout) que não devem, por si só, criar uma sessão do dia.
 */
export function useTodaySessionCache() {
  return useQuery({
    queryKey: TODAY_KEY,
    queryFn: fetchTodayWithPending,
    enabled: false,
  });
}

export function useCreateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (date: string) => sessionService.createSession(date),
    onSuccess: () => qc.invalidateQueries({ queryKey: TODAY_KEY }),
  });
}

/**
 * Registro de série com fila offline (C4): a série é gravada no aparelho com
 * um clientId e então enviada. Se a rede falhar ela fica na tela e na fila
 * (erro RecordQueuedError) e o useOfflineSync reenvia depois; o backend
 * deduplica pelo clientId. Só uma recusa definitiva do servidor desfaz a série.
 */
export function useAddRecord(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ clientId, ...payload }: AddRecordPayload & { clientId: string }) => {
      const userId = tokenStorage.getUserId();
      if (!userId) return Promise.reject(new Error("Sessão expirada"));
      return recordQueue.submit({
        clientId,
        sessionId,
        userId,
        payload,
        createdAt: Date.now(),
        attempts: 0,
      });
    },
    onMutate: async (payload) => {
      await qc.cancelQueries({ queryKey: TODAY_KEY });
      const prev = qc.getQueryData<TrainingSession>(TODAY_KEY);
      if (prev) {
        const optimisticRecord: LoggedSet = {
          _id: `optimistic-${payload.clientId}`,
          clientId: payload.clientId,
          exerciseName: payload.exerciseName,
          seriesType: payload.seriesType,
          seriesOrder: payload.seriesOrder,
          weight: payload.weight,
          repsCompleted: payload.repsCompleted,
          restTime: payload.restTime,
        };
        qc.setQueryData<TrainingSession>(TODAY_KEY, {
          ...prev,
          records: [...(prev.records ?? []), optimisticRecord],
        });
      }
      return { prev };
    },
    onError: (err, payload, context) => {
      if (err instanceof RecordQueuedError) return;
      if (!context?.prev) return;
      // Remove só esta série: outras podem ter entrado depois do snapshot.
      qc.setQueryData<TrainingSession>(TODAY_KEY, (current) =>
        current
          ? {
              ...current,
              records: (current.records ?? []).filter(
                (r) => r.clientId !== payload.clientId,
              ),
            }
          : current,
      );
    },
    onSuccess: async (data) => {
      // A resposta traz a sessão do servidor; séries que ainda estão na fila
      // continuam visíveis por cima dela.
      qc.setQueryData(TODAY_KEY, await mergePending(data.session));
    },
  });
}

export { newClientId };

export function useUpdateRecord(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      recordId,
      payload,
    }: {
      recordId: string;
      payload: UpdateRecordPayload;
    }) => sessionService.updateRecord(sessionId, recordId, payload),
    onSuccess: (data) => {
      qc.setQueryData(TODAY_KEY, data);
    },
  });
}

export function useDeleteRecord(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (recordId: string) =>
      sessionService.deleteRecord(sessionId, recordId),
    onSuccess: (data) => {
      qc.setQueryData(TODAY_KEY, data);
    },
  });
}

/** Séries desta sessão que continuam no aparelho depois de tentar enviar. */
async function flushSessionRecords(sessionId: string): Promise<number> {
  const userId = tokenStorage.getUserId();
  if (!userId) return 0;
  await recordQueue.drain(userId);
  const left = await recordQueue.list(userId);
  return left.filter((i) => i.sessionId === sessionId).length;
}

export function useCompleteSession(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CompleteSessionPayload) => {
      // Concluir com séries ainda no aparelho fecharia a sessão sem elas.
      const pending = await flushSessionRecords(sessionId);
      if (pending > 0) {
        throw new Error(
          `${pending} série(s) ainda não foram enviadas. ` +
            "Conecte-se à internet para concluir o treino.",
        );
      }
      return sessionService.completeSession(sessionId, payload);
    },
    onSuccess: (data) => {
      qc.setQueryData(TODAY_KEY, data.session);
    },
  });
}

export function useStartSession(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => sessionService.startSession(sessionId),
    onSuccess: (data) => {
      qc.setQueryData(TODAY_KEY, data);
    },
  });
}

export function usePauseSession(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => sessionService.pauseSession(sessionId),
    onSuccess: (data) => {
      qc.setQueryData(TODAY_KEY, data);
    },
  });
}
