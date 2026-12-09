"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styled from "styled-components";

import { Button, Card, DisplayTitle, Eyebrow, Skeleton } from "@/components/ui";
import { COMPLETED_REVIEW_PATH } from "@/lib/completedView";
import { useTodayCalendar, useWeeklyCalendar } from "@/hooks/useCalendar";
import { useHistory, useWeekSummary } from "@/hooks/useInsights";
import { useTrainingSheet } from "@/hooks/useTrainingSheet";
import { useWorkoutInProgress } from "@/hooks/useWorkoutInProgress";
import { todayIso } from "@/lib/formatDate";
import { compactSeries, estimateMinutes } from "@/lib/homeView";
import type { DayOfWeek } from "@/types";

import { DAY_FULL_LABELS, DAY_LABELS } from "../../utils";
import { BoxingWeekCard, PunchupHomeCard } from "@/components/punchup/HomeEntry";

import { LastSessionCard, WeekQueueCards } from "../HomeCards";

const ORDER: DayOfWeek[] = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];

/**
 * Início sem o modo programa: o dia da ficha semanal (SPEC etapa 5), com a
 * troca de dia só para ver; treinar é sempre o dia de hoje.
 */
export default function SheetHome() {
  const router = useRouter();
  const sheet = useTrainingSheet();
  const today = useTodayCalendar();
  const running = useWorkoutInProgress();
  // Dias da semana com treino feito (restaurado: a faixa marcava os concluídos).
  const weekCalendar = useWeeklyCalendar();
  const doneDows = new Set((weekCalendar.data?.days ?? []).filter((d) => d.sessionStatus === "recorded").map((d) => d.dayOfWeek));
  const week = useWeekSummary();
  const history = useHistory();
  const todayDow = today.data?.dayOfWeek ?? null;
  const [picked, setPicked] = useState<DayOfWeek | null>(null);
  const viewDow = picked ?? todayDow;
  const viewingToday = !picked || picked === todayDow;

  if ((sheet.isLoading && !sheet.data) || (today.isLoading && !today.data)) {
    return <Skeleton $h={340} />;
  }

  if (!sheet.data) {
    return (
      <Card $accent style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Eyebrow $tone="brand">Primeiro passo</Eyebrow>
        <DisplayTitle $size={36}>Monte seus treinos</DisplayTitle>
        <StyledText>Escolha entre a ficha semanal (um treino por dia da semana) e o modo programa (fila A → B → C com ciclos).</StyledText>
        <Button onClick={() => router.push("/program")}>Montar o programa</Button>
        <Button variant="secondary" onClick={() => router.push("/training-plan")}>
          Usar a ficha semanal
        </Button>
      </Card>
    );
  }

  const day = sheet.data.days.find((d) => d.dayOfWeek === viewDow) ?? null;
  const isRest = !day || day.status === "rest";
  const exercises = day?.exercises ?? [];
  const sessionStatus = viewingToday ? today.data?.recordedSession?.status : undefined;
  const done = sessionStatus === "completed" || sessionStatus === "skipped";
  // Também conta o treino começado sem séries ainda (cronômetro rodando).
  const inProgress =
    viewingToday && !done && (running.inProgress || (!!today.data?.recordedSession && (today.data?.recordedSession?.recordCount ?? 0) > 0));
  const lastSession = history.data?.sessions.find((s) => s.day !== todayIso() || s.status === "completed");

  return (
    <>
      <StyledDays role="radiogroup" aria-label="Dia da ficha">
        {ORDER.map((dow) => {
          const d = sheet.data!.days.find((x) => x.dayOfWeek === dow);
          const checked = dow === viewDow;
          return (
            <StyledDay
              key={dow}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={`${DAY_FULL_LABELS[dow]}${dow === todayDow ? " (hoje)" : ""}${d?.status === "rest" ? ", descanso" : ""}${doneDows.has(dow) ? ", treino feito" : ""}`}
              $checked={checked}
              $today={dow === todayDow}
              $rest={d?.status === "rest"}
              onClick={() => setPicked(dow === todayDow ? null : dow)}
            >
              {DAY_LABELS[dow]}
              {doneDows.has(dow) && (
                <StyledDayDone aria-hidden="true">
                  <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                </StyledDayDone>
              )}
            </StyledDay>
          );
        })}
      </StyledDays>

      <Card style={{ display: "flex", flexDirection: "column", gap: 14, padding: "20px 18px 18px" }}>
        <StyledRow>
          <Eyebrow $tone="brand">{viewingToday ? "Hoje" : DAY_FULL_LABELS[viewDow ?? "monday"]}</Eyebrow>
          {!isRest && exercises.length > 0 && <StyledMuted>~{estimateMinutes(exercises)} min</StyledMuted>}
        </StyledRow>
        <DisplayTitle $size={48}>{isRest ? "Descanso" : done ? "Concluído" : "Treino do dia"}</DisplayTitle>
        {isRest ? (
          <StyledText>Dia de recuperar. O corpo cresce no descanso.</StyledText>
        ) : exercises.length === 0 ? (
          <StyledText>Nenhum exercício neste dia da ficha.</StyledText>
        ) : (
          <StyledList>
            {exercises.map((e) => (
              <li key={e._id}>
                <span>{e.name}</span>
                <StyledMono>{compactSeries(e)}</StyledMono>
              </li>
            ))}
          </StyledList>
        )}
        {!isRest && exercises.length > 0 && viewingToday && !done && (
          <Button onClick={() => router.push("/train")}>{inProgress ? "Continuar treino" : "Iniciar treino"}</Button>
        )}
        {!viewingToday && viewDow && (
          <Button variant="secondary" onClick={() => router.push(`/training-plan/${viewDow}`)}>
            Editar {DAY_FULL_LABELS[viewDow].toLowerCase()}
          </Button>
        )}
        {done && viewingToday && (
          <Button variant="secondary" onClick={() => router.push(COMPLETED_REVIEW_PATH)}>
            Ver o resumo
          </Button>
        )}
      </Card>

      <PunchupHomeCard />

      <WeekQueueCards week={week.data} boxing={<BoxingWeekCard />} />

      {lastSession && <LastSessionCard session={lastSession} />}

      <Card $dashed style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <Eyebrow>Modo programa</Eyebrow>
        <StyledText>Fila A → B → C com ciclos, RIR alvo e deload, que se encaixa nos dias de boxe.</StyledText>
        <Link href="/program" style={{ color: "var(--lu-brand-text)", fontWeight: 600, minHeight: 44, display: "inline-flex", alignItems: "center" }}>
          Conhecer o modo programa
        </Link>
      </Card>
    </>
  );
}

const StyledDays = styled.div`
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
`;

const StyledDayDone = styled.span`
  position: absolute;
  top: -5px;
  right: -5px;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  background: var(--lu-brand);
  color: var(--lu-on-brand);
  box-shadow: 0 0 0 2px var(--lu-bg);
`;

const StyledDay = styled.button<{ $checked: boolean; $today: boolean; $rest: boolean }>`
  position: relative;
  height: 44px;
  border-radius: 12px;
  border: 1px solid ${({ $checked, $today }) => ($checked ? "var(--lu-brand)" : $today ? "var(--lu-line-strong)" : "var(--lu-line)")};
  background: ${({ $checked }) => ($checked ? "var(--lu-brand)" : "var(--lu-surface)")};
  color: ${({ $checked, $rest }) => ($checked ? "var(--lu-on-brand)" : $rest ? "var(--lu-text-3)" : "var(--lu-text)")};
  font-family: var(--lu-font-mono);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
`;

const StyledRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const StyledMuted = styled.span`
  font-size: 13px;
  color: var(--lu-text-2);
`;

const StyledText = styled.p`
  margin: 0;
  font-size: 15px;
  line-height: 1.45;
`;

const StyledList = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    min-height: 36px;
    border-top: 1px solid var(--lu-line);
    font-size: 15px;
  }
`;

const StyledMono = styled.span`
  font-family: var(--lu-font-mono);
  font-size: 13px;
  color: var(--lu-text-2);
  white-space: nowrap;
`;
