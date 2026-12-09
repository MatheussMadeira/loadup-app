"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { isRecordItem, isStartItem, isUpdateItem, onQueueEvent, recordQueue } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { StartProgramSessionResponse } from "@/types";

import { PROGRAM_NEXT_KEY } from "./useProgram";
import { PUNCHUP_PROGRESS_KEY } from "./usePunchup";
import { mergePending, TODAY_KEY } from "./useSession";

const RETRY_INTERVAL_MS = 20_000;

export interface OfflineSyncState {
  /** Séries guardadas no aparelho esperando envio. */
  records: number;
  /** Há conclusão de treino esperando envio. */
  completing: boolean;
  /** Envio em andamento. */
  syncing: boolean;
  /** O aparelho diz que está sem rede. */
  online: boolean;
  /** A última tentativa com rede falhou (servidor fora, por exemplo). */
  failed: boolean;
}

export interface OfflineSync extends OfflineSyncState {
  /** Tenta enviar agora (pílula "Falhou · toque para tentar de novo"). */
  retry: () => void;
}

const isOnline = () => (typeof navigator === "undefined" ? true : navigator.onLine !== false);

/** Ids de toast compartilhados com quem registrou em primeiro plano. */
export const recordDroppedToastId = (clientId: string) => `record-dropped-${clientId}`;
export const COMPLETE_REJECTED_TOAST_ID = "complete-rejected";

/**
 * Envia a fila do aparelho (séries e conclusão do treino): ao abrir o app
 * (inclusive logo após o login), quando a rede volta, quando a aba volta ao
 * primeiro plano e a cada 20 s enquanto houver pendência.
 */
export function useOfflineSync(): OfflineSync {
  const qc = useQueryClient();
  const [state, setState] = useState<OfflineSyncState>({
    records: 0,
    completing: false,
    syncing: false,
    online: isOnline(),
    failed: false,
  });
  const hasPending = useRef(false);

  const refreshCount = useCallback(async () => {
    const userId = tokenStorage.getUserId();
    const items = userId ? await recordQueue.list(userId) : [];
    const records = items.filter(isRecordItem).length;
    const completing = items.some((i) => i.kind === "complete");
    hasPending.current = items.length > 0;
    setState((prev) => ({
      ...prev,
      records,
      completing,
      online: isOnline(),
      failed: items.length > 0 && prev.failed,
    }));
  }, []);

  const sync = useCallback(async () => {
    const userId = tokenStorage.getUserId();
    if (!userId) return;
    setState((prev) => ({ ...prev, syncing: hasPending.current, online: isOnline() }));
    let failed = false;
    try {
      const result = await recordQueue.drain(userId);
      if (result.sent > 0 || result.dropped > 0) {
        await qc.invalidateQueries({ queryKey: TODAY_KEY });
      }
      // Erro transitório mantém os itens: com o aparelho online, é o
      // servidor que não respondeu (a pílula oferece tentar de novo).
      failed = result.remaining > 0 && isOnline();
    } catch {
      failed = isOnline();
    } finally {
      setState((prev) => ({ ...prev, syncing: false, failed }));
      await refreshCount();
    }
  }, [qc, refreshCount]);

  useEffect(() => {
    void sync();
    const unsubscribeQueue = recordQueue.subscribe(() => void refreshCount());

    const unsubscribeEvents = onQueueEvent((event) => {
      const { item } = event;
      if (event.type === "sent" && isStartItem(item)) {
        // O treino iniciado sem rede ganhou o id do servidor: a tela troca a
        // sessão local pela real (as séries da fila já foram reescritas).
        const session = (event.result as StartProgramSessionResponse).session;
        void mergePending(session).then((merged) => qc.setQueryData(TODAY_KEY, merged));
        void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
        return;
      }
      if (item.kind === "punchup") {
        void qc.invalidateQueries({ queryKey: PUNCHUP_PROGRESS_KEY });
        void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
        if (event.type === "dropped") {
          const reason = event.error instanceof Error ? event.error.message : "";
          toast.error(`Um registro do PunchUp foi recusado pelo servidor${reason ? ` (${reason})` : ""}.`, {
            id: `punchup-dropped-${item.clientId}`,
            duration: 8000,
          });
        } else if (item.attempts > 0 && (item.payload as { op?: string }).op === "complete") {
          toast.success("Treino de boxe sincronizado.", { id: "punchup-synced" });
        }
        return;
      }
      if (event.type === "sent") {
        if (item.kind === "activity") {
          void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
          return;
        }
        // attempts > 0: estava guardada por falta de rede. Na hora, quem
        // concluiu já mostrou o próprio aviso.
        if (item.kind === "complete" && item.attempts > 0) {
          toast.success("Treino concluído e sincronizado.", { id: "complete-synced" });
        }
        return;
      }
      const reason = event.error instanceof Error ? event.error.message : "";
      if (isStartItem(item)) {
        toast.error(
          `O treino ${item.payload.workoutName} iniciado sem conexão foi recusado pelo servidor` +
            `${reason ? ` (${reason})` : ""}. As séries dele não foram salvas.`,
          { id: `start-dropped-${item.clientId}`, duration: 10000 },
        );
        void qc.invalidateQueries({ queryKey: TODAY_KEY });
        void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
        return;
      }
      if (item.kind === "activity") {
        toast.error(`O boxe de hoje não foi registrado${reason ? ` (${reason})` : ""}.`, {
          id: `activity-dropped-${item.clientId}`,
        });
        void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
        return;
      }
      if (isUpdateItem(item)) {
        toast.error(
          `Uma edição de série feita sem conexão foi recusada pelo servidor` +
            `${reason ? ` (${reason})` : ""}. Confira a série no menu de edição do treino.`,
          { id: `edit-dropped-${item.clientId}`, duration: 8000 },
        );
        void qc.invalidateQueries({ queryKey: TODAY_KEY });
        return;
      }
      if (isRecordItem(item)) {
        toast.error(
          `Série ${item.payload.seriesOrder} de ${item.payload.exerciseName} foi recusada ` +
            `pelo servidor${reason ? ` (${reason})` : ""}. Refaça pelo menu de edição do treino.`,
          { id: recordDroppedToastId(item.clientId), duration: 8000 },
        );
      } else {
        toast.error(
          `O treino não foi concluído: ${reason || "recusado pelo servidor"} ` +
            "Abra o treino para revisar e concluir de novo.",
          { id: COMPLETE_REJECTED_TOAST_ID, duration: 10000 },
        );
      }
    });

    const onOnline = () => void sync();
    const onOffline = () => setState((prev) => ({ ...prev, online: false }));
    window.addEventListener("offline", onOffline);
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => {
      if (hasPending.current) void sync();
    }, RETRY_INTERVAL_MS);

    return () => {
      unsubscribeQueue();
      unsubscribeEvents();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [sync, refreshCount, qc]);

  const retry = useCallback(() => void sync(), [sync]);
  return { ...state, retry };
}
