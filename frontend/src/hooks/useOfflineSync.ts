"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { isRecordItem, isStartItem, isUpdateItem, onQueueEvent, recordQueue } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";
import { StartProgramSessionResponse } from "@/types";

import { PROGRAM_NEXT_KEY } from "./useProgram";
import { mergePending, TODAY_KEY } from "./useSession";

const RETRY_INTERVAL_MS = 20_000;

export interface OfflineSyncState {
  /** Séries guardadas no aparelho esperando envio. */
  records: number;
  /** Há conclusão de treino esperando envio. */
  completing: boolean;
}

/** Ids de toast compartilhados com quem registrou em primeiro plano. */
export const recordDroppedToastId = (clientId: string) => `record-dropped-${clientId}`;
export const COMPLETE_REJECTED_TOAST_ID = "complete-rejected";

/**
 * Envia a fila do aparelho (séries e conclusão do treino): ao abrir o app
 * (inclusive logo após o login), quando a rede volta, quando a aba volta ao
 * primeiro plano e a cada 20 s enquanto houver pendência.
 */
export function useOfflineSync(): OfflineSyncState {
  const qc = useQueryClient();
  const [state, setState] = useState<OfflineSyncState>({ records: 0, completing: false });
  const hasPending = useRef(false);

  const refreshCount = useCallback(async () => {
    const userId = tokenStorage.getUserId();
    const items = userId ? await recordQueue.list(userId) : [];
    const records = items.filter(isRecordItem).length;
    const completing = items.some((i) => i.kind === "complete");
    hasPending.current = items.length > 0;
    setState({ records, completing });
  }, []);

  const sync = useCallback(async () => {
    const userId = tokenStorage.getUserId();
    if (!userId) return;
    try {
      const result = await recordQueue.drain(userId);
      if (result.sent > 0 || result.dropped > 0) {
        await qc.invalidateQueries({ queryKey: TODAY_KEY });
      }
    } catch {
      // Sem rede: tenta de novo no próximo gatilho.
    } finally {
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
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [sync, refreshCount, qc]);

  return state;
}
