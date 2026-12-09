"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";

import { ApiError } from "@/lib/apiClient";
import { coachService } from "@/services/coachService";
import type { CoachChatInput, CoachMessage, CoachProposal, CoachStatus } from "@/types/coach";

import { PROGRAM_NEXT_KEY, WORKOUTS_KEY } from "./useProgram";

export const COACH_STATUS_KEY = ["coach", "status"] as const;
export const COACH_MESSAGES_KEY = ["coach", "messages"] as const;

/** Uso do dia e se o Coach está configurado (Perfil e cabeçalho do Coach). */
export function useCoachStatus(enabled = true) {
  return useQuery({
    queryKey: COACH_STATUS_KEY,
    queryFn: coachService.status,
    enabled,
    staleTime: 30_000,
    // Abrir o Coach sempre confere de novo (não confia no que veio do disco).
    refetchOnMount: "always",
  });
}

function useOnline() {
  const [online, setOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

/** Resposta sendo escrita agora (antes de virar mensagem guardada). */
export interface StreamingReply {
  question: string;
  content: string;
  tools: string[];
  proposal: CoachProposal | null;
  /** Ainda sem nenhum texto: spinner pequeno. */
  waiting: boolean;
}

export type CoachNotice =
  | { kind: "rate_limited" | "provider_error" | "daily_limit" | "not_configured" | "network"; message: string }
  | null;

/**
 * Conversa com o Coach: histórico guardado na API, resposta em stream,
 * cartão de confirmação. Fechar o Coach no meio cancela a resposta (a
 * pergunta não conta).
 */
export function useCoach(open: boolean, context: Omit<CoachChatInput, "message">) {
  const qc = useQueryClient();
  const online = useOnline();
  const status = useCoachStatus(open);
  const messages = useQuery({
    queryKey: COACH_MESSAGES_KEY,
    queryFn: () => coachService.messages(30),
    enabled: open && status.data?.configured === true,
    staleTime: 60_000,
  });
  const [reply, setReply] = useState<StreamingReply | null>(null);
  const [notice, setNotice] = useState<CoachNotice>(null);
  const abortRef = useRef<AbortController | null>(null);
  const contextRef = useRef(context);
  contextRef.current = context;

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort();
      abortRef.current = null;
      setReply(null);
    }
  }, [open]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const send = useCallback(
    async (text: string) => {
      const message = text.trim();
      if (!message || abortRef.current) return;
      setNotice(null);
      const controller = new AbortController();
      abortRef.current = controller;
      setReply({ question: message, content: "", tools: [], proposal: null, waiting: true });
      let failed = false;
      try {
        await coachService.chat(
          { message, ...contextRef.current },
          (event) => {
            switch (event.type) {
              case "meta":
                qc.setQueryData<CoachStatus>(COACH_STATUS_KEY, (s) =>
                  s ? { ...s, usedToday: event.usedToday, dailyLimit: event.dailyLimit, remaining: Math.max(0, event.dailyLimit - event.usedToday) } : s,
                );
                break;
              case "tool":
                setReply((r) => (r && !r.tools.includes(event.label) ? { ...r, tools: [...r.tools, event.label] } : r));
                break;
              case "delta":
                setReply((r) => (r ? { ...r, content: r.content + event.text, waiting: false } : r));
                break;
              case "proposal":
                setReply((r) => (r ? { ...r, proposal: event.proposal, waiting: false } : r));
                break;
              case "error":
                failed = true;
                setNotice({ kind: event.code, message: event.message });
                break;
              case "done":
                break;
            }
          },
          controller.signal,
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        failed = true;
        if (error instanceof ApiError && error.code === "ai_daily_limit") setNotice({ kind: "daily_limit", message: error.message });
        else if (error instanceof ApiError && error.code === "ai_not_configured") {
          setNotice({ kind: "not_configured", message: "Coach ainda não configurado." });
          void qc.invalidateQueries({ queryKey: COACH_STATUS_KEY });
        } else setNotice({ kind: "network", message: error instanceof Error ? error.message : "Não deu para falar com o Coach." });
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
      }
      if (controller.signal.aborted) return;
      if (failed) {
        setReply(null);
        void qc.invalidateQueries({ queryKey: COACH_STATUS_KEY });
        return;
      }
      // Guardadas na API: a conversa recarregada já traz pergunta e resposta.
      await qc.invalidateQueries({ queryKey: COACH_MESSAGES_KEY });
      setReply(null);
    },
    [qc],
  );

  const updateProposal = (proposal: CoachProposal) => {
    qc.setQueryData<CoachMessage[]>(COACH_MESSAGES_KEY, (list) =>
      list?.map((m) => (m._id === proposal.id ? { ...m, proposal } : m)),
    );
  };

  const decide = useMutation({
    mutationFn: ({ id, confirm }: { id: string; confirm: boolean }) => (confirm ? coachService.confirm(id) : coachService.keep(id)),
    onSuccess: ({ proposal }) => {
      updateProposal(proposal);
      if (proposal.status === "applied") {
        // O treino mudou: a Execução relê o treino de hoje.
        void qc.invalidateQueries({ queryKey: PROGRAM_NEXT_KEY });
        void qc.invalidateQueries({ queryKey: WORKOUTS_KEY });
      }
    },
    onError: () => {
      void qc.invalidateQueries({ queryKey: COACH_MESSAGES_KEY });
    },
  });

  const clear = useMutation({
    mutationFn: coachService.clear,
    onSuccess: () => qc.setQueryData<CoachMessage[]>(COACH_MESSAGES_KEY, []),
  });

  return {
    online,
    status: status.data ?? null,
    statusLoading: status.isLoading,
    statusFetching: status.isFetching,
    messages: messages.data ?? [],
    messagesLoading: messages.isLoading && status.data?.configured === true,
    reply,
    busy: reply !== null,
    notice,
    dismissNotice: () => setNotice(null),
    send,
    decide,
    clear,
  };
}
