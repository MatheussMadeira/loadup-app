"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import styled from "styled-components";
import { toast } from "sonner";

import { Button, Card, DisplayTitle, Eyebrow, GlassSheet, Skeleton } from "@/components/ui";
import { COMPLETED_REVIEW_PATH } from "@/lib/completedView";
import { useCycle, useHistory, useQueue, useWeekSummary } from "@/hooks/useInsights";
import { useLogBoxing, useProgramNext, useUndoBoxing } from "@/hooks/useProgram";
import { useTodaySessionCache } from "@/hooks/useSession";
import { useStartWorkout } from "@/hooks/useStartWorkout";
import { todayIso } from "@/lib/formatDate";
import { compactSeries, estimateMinutes, inProgressLine, workoutLetter } from "@/lib/homeView";
import { homeSession, uniqueWarnings, warningText, workoutTitle } from "@/lib/program";

import { BoxingWeekCard, PunchupHomeCard } from "@/components/punchup/HomeEntry";

import { CycleCard, LastSessionCard, WeekQueueCards } from "../HomeCards";

const PREVIEW = 3;

/**
 * Início no modo programa (Home.dc.html): ciclo, próximo na fila, semana e
 * fila, última sessão. Abre do cache sem rede.
 */
export default function ProgramHome() {
  const router = useRouter();
  const next = useProgramNext(true);
  const cycle = useCycle(true);
  const queue = useQueue(true);
  const week = useWeekSummary();
  const history = useHistory();
  const cachedToday = useTodaySessionCache();
  const { startWorkout, isPending } = useStartWorkout();
  const logBoxing = useLogBoxing();
  const undoBoxing = useUndoBoxing();
  const [expanded, setExpanded] = useState(false);
  const [confirmGap, setConfirmGap] = useState(false);

  if (next.isLoading && !next.data) {
    return (
      <>
        <Skeleton $h={110} />
        <Skeleton $h={340} />
      </>
    );
  }

  if (!next.data) {
    return (
      <Card>
        <Eyebrow>Sem conexão</Eyebrow>
        <StyledText>Não deu para carregar o programa e não há dados salvos no aparelho.</StyledText>
        <Button variant="secondary" onClick={() => next.refetch()}>
          Tentar de novo
        </Button>
      </Card>
    );
  }

  const data = next.data;
  const today = homeSession(cachedToday.data, data.todaySession, todayIso());
  const todayOption = today?.workoutId ? data.options.find((o) => o.workoutId === today.workoutId) : null;
  const doneToday = today?.status === "completed";
  const selected = todayOption ?? data.next ?? null;
  const inProgress = !!today && !doneToday && !!todayOption;
  const boxingToday = data.warnings.some((w) => w.code === "boxing_today");
  const warnings = selected ? uniqueWarnings(data.warnings, selected.warnings).filter((w) => w.code !== "boxing_today") : [];
  const gapWarning = warnings.find((w) => w.code === "min_gap");
  const lastSession = history.data?.sessions.find((s) => s.day !== todayIso() || s.status === "completed");
  const firstTime = !history.isLoading && (history.data?.sessions.length ?? 0) === 0 && !today;

  const letter = selected ? workoutLetter({ name: selected.name }) : "";
  const title = selected ? workoutTitle(selected.name) : "";
  const exercises = selected?.exercises ?? [];
  const shown = expanded ? exercises : exercises.slice(0, PREVIEW);

  const onStart = (force = false) => {
    if (!selected) return;
    if (inProgress) {
      router.push("/train");
      return;
    }
    if (gapWarning && !force) {
      setConfirmGap(true);
      return;
    }
    setConfirmGap(false);
    startWorkout(selected, data);
  };

  const toggleBoxing = () => {
    if (boxingToday) {
      undoBoxing.mutate(undefined, { onError: () => toast.error("Para desfazer o boxe é preciso estar com conexão.") });
      return;
    }
    logBoxing.mutate(undefined, {
      onSuccess: (outcome) =>
        toast.success(outcome === "queued" ? "Boxe salvo no aparelho; será enviado quando o sinal voltar." : "Boxe registrado."),
      onError: (error) => toast.error(error.message || "Não foi possível registrar o boxe."),
    });
  };

  return (
    <>
      {cycle.data && <CycleCard cycle={cycle.data} />}

      {firstTime && (
        <Card $accent style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Eyebrow $tone="brand">Bem-vindo</Eyebrow>
          <StyledText>Confira a fila e os treinos antes do primeiro treino: dá para mudar a ordem, as séries e as regras de descanso.</StyledText>
          <Button variant="secondary" onClick={() => router.push("/queue")}>
            Ver a fila
          </Button>
        </Card>
      )}

      {!selected ? (
        <Card style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Eyebrow>Fila vazia</Eyebrow>
          <StyledText>Nenhum treino na fila. Monte a fila no programa.</StyledText>
          <Button variant="secondary" onClick={() => router.push("/program")}>
            Montar a fila
          </Button>
        </Card>
      ) : doneToday ? (
        <Card $accent style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Eyebrow $tone="brand">Treino de hoje concluído</Eyebrow>
          <DisplayTitle $size={40}>{title}</DisplayTitle>
          <StyledText>O próximo da fila fica para amanhã. Descanse bem.</StyledText>
          <Button variant="secondary" onClick={() => router.push(COMPLETED_REVIEW_PATH)}>
            Ver o resumo
          </Button>
        </Card>
      ) : (
        <Card style={{ display: "flex", flexDirection: "column", gap: 14, padding: "20px 18px 18px" }}>
          <StyledRow>
            <Eyebrow $tone="brand">{inProgress ? "Em andamento" : selected.isNext ? "Próximo na fila" : "Treino de hoje"}</Eyebrow>
            <StyledMuted>~{estimateMinutes(exercises)} min</StyledMuted>
          </StyledRow>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <DisplayTitle $size={52}>{title}</DisplayTitle>
            <StyledSub>
              {selected.name !== title ? `${selected.name} · ` : ""}
              {exercises.length} {exercises.length === 1 ? "exercício" : "exercícios"}
            </StyledSub>
          </div>

          <StyledList aria-label={`Exercícios do ${title}`}>
            {shown.map((e) => (
              <li key={e._id}>
                <span>{e.name}</span>
                <StyledMono>{compactSeries(e)}</StyledMono>
              </li>
            ))}
            {exercises.length > PREVIEW && (
              <li>
                <StyledMore type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
                  {expanded ? "Mostrar menos" : `Ver os outros ${exercises.length - PREVIEW}`}
                </StyledMore>
              </li>
            )}
          </StyledList>

          {warnings.length > 0 && (
            <StyledWarnings>
              {warnings.map((w) => (
                <li key={`${w.code}-${w.otherWorkoutId ?? ""}`}>{warningText(w)}</li>
              ))}
            </StyledWarnings>
          )}

          <Button onClick={() => onStart()} busy={isPending}>
            {!isPending && (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 4.5v15l12-7.5z" />
              </svg>
            )}
            {inProgress ? `Continuar treino ${letter}` : `Iniciar treino ${letter}`}
          </Button>
          {inProgress && today && (
            <StyledMuted style={{ textAlign: "center" }}>{inProgressLine(exercises, today.records)}</StyledMuted>
          )}
          <Button variant="secondary" onClick={toggleBoxing} aria-pressed={boxingToday} disabled={logBoxing.isPending || undoBoxing.isPending}>
            {boxingToday ? "✓ Boxe hoje" : "Fiz boxe hoje"}
          </Button>
        </Card>
      )}

      <PunchupHomeCard />

      <WeekQueueCards week={week.data} queue={queue.data} boxing={<BoxingWeekCard />} />

      {lastSession && <LastSessionCard session={lastSession} />}

      <StyledLinks>
        <Link href="/training-plan">Ficha semanal</Link>
        <Link href="/program">Programa</Link>
      </StyledLinks>

      <GlassSheet open={confirmGap} onClose={() => setConfirmGap(false)} title="Começar mesmo assim?">
        <StyledSheet>
          <StyledText>{gapWarning ? warningText(gapWarning) : ""} A regra de descanso é um aviso: você decide.</StyledText>
          <Button onClick={() => onStart(true)} busy={isPending}>
            Começar agora
          </Button>
          <Button variant="secondary" onClick={() => router.push("/queue")}>
            Escolher outro na fila
          </Button>
        </StyledSheet>
      </GlassSheet>
    </>
  );
}

const StyledRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const StyledMuted = styled.span`
  font-size: 13px;
  color: var(--lu-text-2);
`;

const StyledSub = styled.div`
  font-size: 16px;
  color: var(--lu-text);
`;

const StyledText = styled.p`
  margin: 0;
  font-size: 15px;
  line-height: 1.45;
  color: var(--lu-text);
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

const StyledMore = styled.button`
  background: none;
  border: 0;
  padding: 0;
  min-height: 36px;
  color: var(--lu-brand-text);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
`;

const StyledWarnings = styled.ul`
  margin: 0;
  padding: 10px 12px;
  list-style: none;
  border-radius: var(--lu-radius-md);
  background: var(--lu-warn-bg);
  color: var(--lu-warn);
  font-size: 13px;
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const StyledLinks = styled.nav`
  display: flex;
  justify-content: center;
  gap: 20px;
  a {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    color: var(--lu-text-2);
    font-size: 14px;
    font-weight: 600;
  }
`;

const StyledSheet = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 8px;
`;
