"use client";

import { useQuery } from "@tanstack/react-query";

import { todayIso } from "@/lib/formatDate";
import { homeSession } from "@/lib/program";
import { workoutInProgress } from "@/lib/workoutInProgress";
import { programService } from "@/services/programService";

import { PROGRAM_NEXT_KEY } from "./useProgram";
import { useTodaySessionCache } from "./useSession";

/**
 * Sessão de hoje em andamento, só do cache (sessão de hoje ou a que veio no
 * /program/next): nada de rede, serve para qualquer tela.
 */
export function useWorkoutInProgress() {
  const cached = useTodaySessionCache();
  const next = useQuery({
    queryKey: PROGRAM_NEXT_KEY,
    queryFn: () => programService.getNext(),
    enabled: false,
  });
  const today = todayIso();
  const session = homeSession(cached.data, next.data?.todaySession, today) ?? cached.data ?? null;
  const inProgress = workoutInProgress(session, today);
  return { session: inProgress ? session : null, inProgress };
}
