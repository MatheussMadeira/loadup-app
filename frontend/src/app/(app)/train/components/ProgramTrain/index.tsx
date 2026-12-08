"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import PageTransition from "@/components/PageTransition";
import { useProgramNext } from "@/hooks/useProgram";
import { useTodaySession } from "@/hooks/useSession";
import { buildProgramDay, workoutTitle } from "@/lib/program";
import { DayOfWeek } from "@/types";

import { StyledDayCardSkeleton, StyledPage } from "../../styles";
import { type AppView } from "../../utils";
import RestAlertsModal from "../RestAlertsModal";
import SessionView from "../SessionView";
import WorkoutIntro from "../WorkoutIntro";

/**
 * Treino do modo programa. A sessão de hoje já nasceu com o treino escolhido
 * na tela inicial (POST /program/sessions, ou a sessão local se não havia
 * rede); os exercícios vêm do /program/next em cache, já com o volume da
 * semana (deload com menos séries).
 */
export default function ProgramTrain() {
  const router = useRouter();
  const [view, setView] = useState<AppView>("tabs");
  const next = useProgramNext(true);
  const todaySession = useTodaySession();
  const session = todaySession.data;

  const option = useMemo(
    () => next.data?.options.find((o) => o.workoutId === session?.workoutId) ?? null,
    [next.data, session?.workoutId],
  );
  const day = useMemo(
    () => (option && session ? buildProgramDay(option, session.dayOfWeek as DayOfWeek) : undefined),
    [option, session],
  );
  const boxingToday = next.data?.warnings.some((w) => w.code === "boxing_today") ?? false;

  // Mesma regra da ficha: só redireciona sozinho fora da sessão, que decide
  // a hora de ir para a tela de concluído (alertas de fim de treino antes).
  useEffect(() => {
    if (view !== "session" && (session?.status === "completed" || session?.status === "skipped")) {
      router.push("/session/completed");
    }
  }, [view, session?.status, router]);

  useEffect(() => {
    if (!day || !session) return;
    if (session.status === "active") setView("session");
    else if (session.status === "partial") setView((v) => (v === "tabs" ? "intro" : v));
  }, [day, session]);

  // Sessão de hoje sem treino do programa (ou o treino saiu do programa):
  // a escolha é feita na tela inicial.
  const missingWorkout =
    !todaySession.isLoading && !next.isLoading && (!session?.workoutId || (next.data && !option));
  useEffect(() => {
    if (missingWorkout && view !== "session") router.replace("/home");
  }, [missingWorkout, view, router]);

  if (view === "session" && day && option && session) {
    return (
      <>
        <SessionView
          dayOfWeek={day.dayOfWeek}
          sheetDay={day}
          onBack={() => router.push("/home")}
          program={{ workoutId: option.workoutId, title: workoutTitle(option.name), boxingToday }}
        />
        <RestAlertsModal />
      </>
    );
  }

  if (view === "intro" && day && option) {
    return (
      <>
        <WorkoutIntro
          dayOfWeek={day.dayOfWeek}
          sheetDay={day}
          title={workoutTitle(option.name)}
          subtitle={next.data?.label}
          onBack={() => router.push("/home")}
          onStart={() => setView("session")}
        />
        <RestAlertsModal />
      </>
    );
  }

  return (
    <PageTransition>
      <StyledPage>
        <div style={{ padding: "20px 16px", display: "flex", flexDirection: "column", gap: "12px" }}>
          <StyledDayCardSkeleton />
          <StyledDayCardSkeleton />
        </div>
      </StyledPage>
    </PageTransition>
  );
}
