"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { todayIso } from "@/lib/formatDate";
import { RecordQueuedError, RecordRejectedError } from "@/lib/offlineQueue";
import { buildLocalSession } from "@/lib/program";
import {
  clearRejected,
  completionClientId,
  getRejected,
  isRecordItem,
  isStartItem,
  isUpdateItem,
  newClientId,
  QueuedSet,
  ratingsClientId,
  recordQueue,
  SessionHasRejectedRecordsError,
  updateClientId,
} from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { sessionService } from "@/services/sessionService";
import {
  AddRecordPayload,
  AddRecordResponse,
  CompleteSessionPayload,
  CompleteSessionResponse,
  LoggedSet,
  SessionRatings,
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
  // Treino do programa iniciado sem rede e ainda na fila: a sessão de hoje é a
  // local. Ir ao /today agora criaria (ou devolveria) outra sessão do dia.
  const userId = tokenStorage.getUserId();
  if (userId) {
    const start = (await recordQueue.list(userId))
      .filter(isStartItem)
      .find((i) => i.payload.date === todayIso());
    if (start) {
      return mergePending(
        buildLocalSession({
          clientId: start.clientId,
          userId,
          date: start.payload.date,
          workoutId: start.payload.workoutId,
          workoutName: start.payload.workoutName,
          program: start.payload.program,
          createdAt: start.createdAt,
        }),
      );
    }
  }
  return mergePending(await sessionService.getTodaySession());
}

export async function mergePending(session: TrainingSession): Promise<TrainingSession> {
  const userId = tokenStorage.getUserId();
  if (!userId) return session;
  const queued = (await recordQueue.list(userId)).filter(
    (i) => i.sessionId === session._id,
  );
  if (!queued.length) return session;
  const known = new Set(
    (session.records ?? []).map((r) => r.clientId).filter(Boolean),
  );
  const extra = queued
    .filter(isRecordItem)
    .filter((i) => !known.has(i.clientId))
    .map(queuedToLoggedSet);
  const completion = queued.find((i) => i.kind === "complete");
  const completionPayload = completion?.payload as CompleteSessionPayload | undefined;
  // Edições na fila vão por cima, depois das séries (inclusive das que ainda
  // não chegaram ao servidor): é a ordem em que o servidor vai aplicar.
  let records = [...(session.records ?? []), ...extra];
  for (const edit of queued.filter(isUpdateItem)) {
    records = applyRecordChanges(records, edit.payload.recordClientId, edit.payload.changes);
  }
  return {
    ...session,
    // Conclusão ainda na fila: a tela já trata o treino como encerrado.
    ...(completionPayload ? { status: completionPayload.status } : {}),
    records,
  };
}

/** A série com esse clientId com os campos editados. */
export function applyRecordChanges(
  records: LoggedSet[],
  recordClientId: string,
  changes: UpdateRecordPayload,
): LoggedSet[] {
  return records.map((r) => (r.clientId === recordClientId ? { ...r, ...changes } : r));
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
        kind: "record",
        clientId,
        sessionId,
        userId,
        payload,
        createdAt: Date.now(),
        attempts: 0,
      }) as Promise<AddRecordResponse>;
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
          durationSec: payload.durationSec,
          distanceM: payload.distanceM,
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

export type UpdateRecordOutcome = { kind: "done" } | { kind: "queued" };

/**
 * Edição de série pela fila offline: um item por série (pelo clientId dela),
 * a última edição vence, e o servidor a aplica depois do registro da própria
 * série. A tela muda na hora; sem rede, a edição fica guardada no aparelho.
 * Série antiga, de antes do clientId: só com rede, direto no _id.
 */
export function useUpdateRecord(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      record,
      payload,
    }: {
      record: LoggedSet;
      payload: UpdateRecordPayload;
    }): Promise<UpdateRecordOutcome> => {
      if (!record.clientId) {
        qc.setQueryData(TODAY_KEY, await sessionService.updateRecord(sessionId, record._id, payload));
        return { kind: "done" };
      }
      const userId = tokenStorage.getUserId();
      if (!userId) throw new Error("Sessão expirada. Entre de novo.");
      try {
        const data = (await recordQueue.submit({
          kind: "update",
          clientId: updateClientId(record.clientId),
          sessionId,
          userId,
          payload: { recordClientId: record.clientId, changes: payload },
          createdAt: Date.now(),
          attempts: 0,
        })) as TrainingSession;
        qc.setQueryData(TODAY_KEY, await mergePending(data));
        return { kind: "done" };
      } catch (error) {
        if (error instanceof RecordQueuedError) return { kind: "queued" };
        if (error instanceof RecordRejectedError) throw error.cause;
        throw error;
      }
    },
    onMutate: async ({ record, payload }) => {
      await qc.cancelQueries({ queryKey: TODAY_KEY });
      qc.setQueryData<TrainingSession>(TODAY_KEY, (current) =>
        current
          ? {
              ...current,
              records: (current.records ?? []).map((r) =>
                (record.clientId && r.clientId === record.clientId) || r._id === record._id
                  ? { ...r, ...payload }
                  : r,
              ),
            }
          : current,
      );
    },
    // Recusada de vez (ou erro sem fila): a tela volta ao que o servidor tem.
    onError: () => qc.invalidateQueries({ queryKey: TODAY_KEY }),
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

export type CompleteOutcome =
  | { kind: "done"; data: CompleteSessionResponse }
  /** Sem conexão: a conclusão ficou na fila, depois das séries da sessão. */
  | { kind: "queued" };

/**
 * Conclusão do treino pela fila offline: vai depois das séries da mesma
 * sessão e, sem rede, fica guardada (outcome "queued"), levando a hora real
 * da conclusão para o tempo ativo sair certo.
 *
 * Só bloqueia (SessionHasRejectedRecordsError) se alguma série desta sessão
 * foi recusada de vez pelo servidor. `force` conclui assim mesmo, depois de
 * o usuário ver o aviso.
 */
export function useCompleteSession(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      force,
      ...payload
    }: CompleteSessionPayload & { force?: boolean }): Promise<CompleteOutcome> => {
      const userId = tokenStorage.getUserId();
      if (!userId) throw new Error("Sessão expirada. Entre de novo.");

      const rejected = await getRejected(userId, sessionId);
      if (rejected.length && !force) throw new SessionHasRejectedRecordsError(rejected);
      if (rejected.length) await clearRejected(userId, sessionId);

      try {
        const data = (await recordQueue.submit({
          kind: "complete",
          clientId: completionClientId(sessionId),
          sessionId,
          userId,
          payload: { ...payload, completedAt: new Date().toISOString() },
          createdAt: Date.now(),
          attempts: 0,
        })) as CompleteSessionResponse;
        return { kind: "done", data };
      } catch (error) {
        if (error instanceof RecordQueuedError) return { kind: "queued" };
        // Série recusada no meio deste mesmo envio: mesma regra do bloqueio.
        if (error instanceof RecordRejectedError) throw error.cause;
        throw error;
      }
    },
    onSuccess: (outcome, variables) => {
      if (outcome.kind === "done") {
        qc.setQueryData(TODAY_KEY, outcome.data.session);
        // Fila, semana, ciclo, histórico e progresso mudam com o treino feito.
        void qc.invalidateQueries({ queryKey: ["program"], refetchType: "inactive" });
        void qc.invalidateQueries({ queryKey: ["history"], refetchType: "inactive" });
        void qc.invalidateQueries({ queryKey: ["progress"], refetchType: "inactive" });
        return;
      }
      qc.setQueryData<TrainingSession>(TODAY_KEY, (current) =>
        current ? { ...current, status: variables.status } : current,
      );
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

/**
 * Check-in da tela de concluído (esforço, sono, boxe). Pela fila offline,
 * depois da conclusão da mesma sessão; sem rede, fica guardado ("queued").
 */
export function useRateSession(sessionId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ratings: SessionRatings): Promise<"done" | "queued"> => {
      const userId = tokenStorage.getUserId();
      if (!userId) throw new Error("Sessão expirada. Entre de novo.");
      try {
        await recordQueue.submit({
          kind: "ratings",
          clientId: ratingsClientId(sessionId),
          sessionId,
          userId,
          payload: ratings,
          createdAt: Date.now(),
          attempts: 0,
        });
        return "done";
      } catch (error) {
        if (error instanceof RecordQueuedError) return "queued";
        throw error;
      }
    },
    onSuccess: (_outcome, ratings) => {
      qc.setQueryData<TrainingSession>(TODAY_KEY, (current) =>
        current ? { ...current, ratings: { ...current.ratings, ...ratings } } : current,
      );
      // A regra das notas de boxe aparece no próximo /program/next.
      void qc.invalidateQueries({ queryKey: ["program"], refetchType: "inactive" });
      void qc.invalidateQueries({ queryKey: ["history"], refetchType: "inactive" });
    },
  });
}
