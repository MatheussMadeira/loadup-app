"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { recordQueue } from "@/lib/recordQueue";
import { tokenStorage } from "@/lib/tokenStorage";

import { TODAY_KEY } from "./useSession";

const RETRY_INTERVAL_MS = 20_000;

/**
 * Envia as séries guardadas no aparelho: ao abrir o app (inclusive logo após o
 * login), quando a rede volta, quando a aba volta ao primeiro plano e a cada
 * 20 s enquanto houver pendência. Devolve quantas séries ainda faltam.
 */
export function useOfflineSync(): number {
  const qc = useQueryClient();
  const [pending, setPending] = useState(0);
  const pendingRef = useRef(0);

  const refreshCount = useCallback(async () => {
    const userId = tokenStorage.getUserId();
    const count = userId ? (await recordQueue.list(userId)).length : 0;
    pendingRef.current = count;
    setPending(count);
  }, []);

  const sync = useCallback(async () => {
    const userId = tokenStorage.getUserId();
    if (!userId) return;
    try {
      const result = await recordQueue.drain(userId);
      if (result.sent > 0 || result.dropped > 0) {
        await qc.invalidateQueries({ queryKey: TODAY_KEY });
      }
      if (result.dropped > 0) {
        toast.error(
          `${result.dropped} série(s) guardada(s) no aparelho foram recusadas pelo servidor ` +
            "e descartadas. Confira o treino.",
          { duration: 8000 },
        );
      }
    } catch {
      // Sem rede: tenta de novo no próximo gatilho.
    } finally {
      await refreshCount();
    }
  }, [qc, refreshCount]);

  useEffect(() => {
    void sync();
    const unsubscribe = recordQueue.subscribe(() => void refreshCount());

    const onOnline = () => void sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => {
      if (pendingRef.current > 0) void sync();
    }, RETRY_INTERVAL_MS);

    return () => {
      unsubscribe();
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [sync, refreshCount]);

  return pending;
}
