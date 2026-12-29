"use client";

import Link from "next/link";
import styled from "styled-components";

import { Card, CycleStrip, Eyebrow } from "@/components/ui";
import { cycleSegments, deloadLine, lastSessionView, rirLabel, workoutLetter } from "@/lib/homeView";
import { todayIso } from "@/lib/formatDate";
import type { CycleInfo, HistorySession, ProgramQueue, WeekSummary } from "@/types/insights";

/** Ciclo: semana N de 4 (pelos treinos), RIR alvo e treinos até o deload. */
export function CycleCard({ cycle }: { cycle: CycleInfo }) {
  const rir = rirLabel(cycle);
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: 12, padding: "16px 18px" }}>
      <StyledRow>
        <Eyebrow>
          {cycle.started ? `Ciclo ${cycle.cycle} · semana ${cycle.week} de ${cycle.cycleWeeks}` : "O ciclo ainda não começou"}
        </Eyebrow>
        {rir && <StyledRir>{rir}</StyledRir>}
      </StyledRow>
      {cycle.started && (
        <CycleStrip
          segments={cycleSegments(cycle)}
          ariaLabel={`Semana ${cycle.week} de ${cycle.cycleWeeks}${cycle.deloadWeek ? `, deload na semana ${cycle.deloadWeek}` : ""}`}
        />
      )}
      <StyledMuted>{cycle.started ? deloadLine(cycle) : cycle.label}</StyledMuted>
    </Card>
  );
}

/** Semana (N/meta) e a fila A B C D com estados. */
/**
 * Metas da semana e fila. Com `boxing` (PunchUp, PU_EntradaInicio): Força e
 * Boxe lado a lado e separados; a fila vai abaixo, inteira.
 */
export function WeekQueueCards({ week, queue, boxing }: { week?: WeekSummary; queue?: ProgramQueue; boxing?: React.ReactNode }) {
  const blocked = queue?.queue.find((q) => q.state === "next" && q.reason) ?? queue?.queue.find((q) => q.state === "blocked");
  const queueCard = (
      <Card as={Link} href="/queue" style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8, textDecoration: "none", color: "inherit" }}>
        <Eyebrow>Fila</Eyebrow>
        {queue ? (
          <>
            <StyledLetters aria-label={queue.queue.map((q) => `${q.label}: ${stateName(q.state)}`).join(", ")}>
              {queue.queue.map((q) => (
                <StyledLetter key={q.workoutId} $state={q.state} aria-hidden="true">
                  {q.label || workoutLetter(q)}
                </StyledLetter>
              ))}
            </StyledLetters>
            <StyledMuted>{blocked?.reason ?? "Toque para ver a fila"}</StyledMuted>
          </>
        ) : (
          <StyledMuted>…</StyledMuted>
        )}
      </Card>
  );
  return (
    <>
    <StyledTwo>
      <Card style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
        <Eyebrow>{boxing ? "Força" : "Semana"}</Eyebrow>
        {week ? (
          <>
            <StyledBig>
              {week.done}
              <span>/{week.target} treinos</span>
            </StyledBig>
            <StyledBars style={{ gridTemplateColumns: `repeat(${Math.max(1, week.target)}, minmax(0, 1fr))` }} aria-hidden="true">
              {Array.from({ length: Math.max(1, week.target) }, (_, i) => (
                <span key={i} data-on={i < week.done} />
              ))}
            </StyledBars>
          </>
        ) : (
          <StyledMuted>…</StyledMuted>
        )}
      </Card>
      {boxing ?? queueCard}
    </StyledTwo>
    {boxing && queue && queueCard}
    </>
  );
}

function stateName(state: string) {
  return state === "done" ? "feito" : state === "next" ? "próximo" : state === "blocked" ? "bloqueado" : state === "optional" ? "opcional" : "pendente";
}

/** Última sessão com notas de boxe e sono. */
export function LastSessionCard({ session }: { session: HistorySession }) {
  const view = lastSessionView(session, todayIso());
  return (
    <Card as={Link} href={`/session/${session.day}`} style={{ padding: "14px 16px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, textDecoration: "none", color: "inherit" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
        <StyledStrong>{view.title}</StyledStrong>
        <StyledMuted>{view.summary}</StyledMuted>
      </div>
      {view.notes.length > 0 && (
        <StyledNotes>
          {view.notes.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </StyledNotes>
      )}
    </Card>
  );
}

const StyledRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
`;

const StyledRir = styled.div`
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 24px;
  color: var(--lu-brand-text);
  white-space: nowrap;
`;

const StyledMuted = styled.div`
  font-size: 13px;
  color: var(--lu-text-2);
`;

const StyledTwo = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
`;

const StyledBig = styled.div`
  font-family: var(--lu-font-display);
  font-weight: 700;
  font-size: 32px;
  line-height: 1;
  span {
    color: var(--lu-text-3);
  }
`;

const StyledBars = styled.div`
  display: grid;
  gap: 4px;
  span {
    height: 6px;
    border-radius: 3px;
    background: var(--lu-line);
  }
  span[data-on="true"] {
    background: var(--lu-brand);
  }
`;

const StyledLetters = styled.div`
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
`;

const StyledLetter = styled.span<{ $state: string }>`
  width: 32px;
  height: 32px;
  border-radius: 8px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 18px;
  ${({ $state }) =>
    $state === "done"
      ? "background: var(--lu-line); color: var(--lu-text-3); text-decoration: line-through;"
      : $state === "next"
        ? "background: var(--lu-brand); color: var(--lu-on-brand);"
        : $state === "optional"
          ? "border: 1px dashed var(--lu-line-strong); color: var(--lu-text-2);"
          : $state === "blocked"
            ? "border: 1px solid var(--lu-warn); color: var(--lu-warn);"
            : "border: 1px solid var(--lu-line-strong); color: var(--lu-text);"}
`;

const StyledStrong = styled.span`
  font-weight: 600;
  font-size: 15px;
`;

const StyledNotes = styled.div`
  display: flex;
  gap: 10px;
  font-family: var(--lu-font-mono);
  font-size: 12px;
  color: var(--lu-text);
  flex-shrink: 0;
`;
