"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import styled, { css } from "styled-components";

import { PunchupQueueEntry } from "@/components/punchup/QueueEntry";
import { Button, Card, DisplayTitle, Eyebrow, GlassSheet, Screen, Skeleton } from "@/components/ui";
import { useQueue } from "@/hooks/useInsights";
import { useProgram, useProgramNext, useWorkouts } from "@/hooks/useProgram";
import { useStartWorkout } from "@/hooks/useStartWorkout";
import { todayIso } from "@/lib/formatDate";
import { estimateMinutes, queueStatusLine, restRuleLines, rirLabel, workoutLetter } from "@/lib/homeView";
import { workoutTitle } from "@/lib/program";
import { startDecision } from "@/lib/workoutInProgress";
import type { QueueItem } from "@/types/insights";

/** Fila (Fila.dc.html): A → B → C → D com feito, próximo, bloqueado e opcional. */
export default function QueuePage() {
  const router = useRouter();
  const program = useProgram();
  const active = !!program.data?.active;
  const queue = useQueue(active);
  const next = useProgramNext(active);
  const workouts = useWorkouts(active);
  const { startWorkout, isPending, running } = useStartWorkout();
  const [picked, setPicked] = useState<QueueItem | null>(null);

  const byId = useMemo(() => new Map((workouts.data ?? []).map((w) => [w._id, w])), [workouts.data]);
  const labels = useMemo(
    () => new Map((queue.data?.queue ?? []).map((q) => [q.workoutId, q.label || workoutLetter(q)])),
    [queue.data],
  );

  if (program.isLoading && !program.data) {
    return (
      <Screen>
        <Skeleton $h={60} />
        <Skeleton $h={300} />
      </Screen>
    );
  }

  if (!active) {
    return (
      <Screen>
        <DisplayTitle $size={48} style={{ marginTop: 8 }}>
          Fila
        </DisplayTitle>
        <Card $accent style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Eyebrow $tone="brand">Modo programa</Eyebrow>
          <p style={{ margin: 0, lineHeight: 1.45 }}>
            A fila é do modo programa: os treinos seguem A → B → C, com ciclos de semanas, RIR alvo e deload. Quem usa a ficha
            semanal treina pelo dia da semana no Início.
          </p>
          <Button onClick={() => router.push("/program")}>Montar o programa</Button>
        </Card>
      </Screen>
    );
  }

  const today = todayIso();
  const cycle = queue.data;
  const startItem = (item: QueueItem) => {
    const option = next.data?.options.find((o) => o.workoutId === item.workoutId);
    startWorkout(option ?? { workoutId: item.workoutId, name: item.name }, next.data);
  };
  const rules = restRuleLines(program.data?.restRules ?? [], labels);
  const todaySession = next.data?.todaySession;
  const trainedToday = todaySession?.status === "completed";
  // Treino em andamento hoje: "Continuar" no lugar de "Iniciar"; os outros esperam.
  const runningLetter = running
    ? (running.workoutId && labels.get(running.workoutId)) || workoutLetter({ name: running.workoutName ?? "Treino" })
    : null;
  const nextItem = queue.data?.queue.find((q) => q.state === "next");
  const showRunningCard = !!running && (!running.workoutId || running.workoutId !== nextItem?.workoutId);

  return (
    <Screen className="lu-stagger">
      <StyledHead>
        <div>
          <DisplayTitle $size={48}>Fila</DisplayTitle>
          {cycle && (
            <Eyebrow style={{ marginTop: 6 }}>
              {cycle.started ? `Ciclo ${cycle.cycle} · semana ${cycle.week}` : "Ciclo ainda não começou"}
              {rirLabel(cycle) ? ` · ${rirLabel(cycle)}` : ""}
            </Eyebrow>
          )}
        </div>
        <Button variant="secondary" block={false} onClick={() => router.push("/program")} style={{ height: 44 }}>
          Editar
        </Button>
      </StyledHead>

      {showRunningCard && (
        <Card $accent style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <Eyebrow $tone="brand">Em andamento</Eyebrow>
          <StyledLine>Termine este antes de começar outro treino hoje.</StyledLine>
          <Button onClick={() => router.push("/train")} style={{ height: 52, fontSize: 20 }}>
            Continuar treino {runningLetter}
          </Button>
        </Card>
      )}

      {queue.isLoading && !queue.data ? (
        <Skeleton $h={320} />
      ) : !queue.data || queue.data.queue.length === 0 ? (
        <Card>
          <Eyebrow>Fila vazia</Eyebrow>
          <p style={{ margin: "8px 0 0" }}>
            Nenhum treino na fila. <Link href="/program">Monte a fila no programa.</Link>
          </p>
        </Card>
      ) : (
        <StyledList className="lu-stagger">
          {queue.data.queue.map((item) => {
            const workout = byId.get(item.workoutId);
            const count = workout?.exercises.length;
            const letter = item.label || workoutLetter(item);
            if (item.state === "next") {
              return (
                <StyledItem key={item.workoutId} $state="next">
                  <StyledTop>
                    <StyledLetter $state="next" aria-hidden="true">
                      {letter}
                    </StyledLetter>
                    <StyledInfo>
                      <Eyebrow $tone="brand">Próximo</Eyebrow>
                      <StyledName $big>{item.name}</StyledName>
                      <StyledLine>
                        {count !== undefined ? `${count} ${count === 1 ? "exercício" : "exercícios"}` : ""}
                        {workout ? ` · ~${estimateMinutes(workout.exercises)} min` : ""}
                      </StyledLine>
                      {item.reason && <StyledLine $warn>{item.reason}</StyledLine>}
                    </StyledInfo>
                  </StyledTop>
                  {!trainedToday &&
                    (startDecision(running, item.workoutId) === "continue" ? (
                      <Button onClick={() => router.push("/train")} style={{ height: 52, fontSize: 20 }}>
                        Continuar treino {letter}
                      </Button>
                    ) : (
                      <Button
                        onClick={() => (item.reason ? setPicked(item) : startItem(item))}
                        busy={isPending}
                        disabled={!!running}
                        style={{ height: 52, fontSize: 20 }}
                      >
                        Iniciar treino {letter}
                      </Button>
                    ))}
                </StyledItem>
              );
            }
            const clickable = item.state !== "done" && !trainedToday;
            const body = (
              <>
                <StyledLetter $state={item.state} aria-hidden="true">
                  {letter}
                </StyledLetter>
                <StyledInfo>
                  <StyledName>{item.name}</StyledName>
                  <StyledLine $warn={item.state === "blocked"}>{queueStatusLine(item, count, today)}</StyledLine>
                </StyledInfo>
                {item.state === "done" && (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--lu-brand-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Feito">
                    <path d="M5 12l5 5 9-10" />
                  </svg>
                )}
                {item.state === "blocked" && (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--lu-warn)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Bloqueado">
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                )}
              </>
            );
            return (
              <StyledItem key={item.workoutId} $state={item.state}>
                {clickable ? (
                  <StyledRowButton type="button" onClick={() => setPicked(item)} aria-label={`${item.name}: ${queueStatusLine(item, count, today)}. Abrir opções`}>
                    {body}
                  </StyledRowButton>
                ) : (
                  <StyledRow>{body}</StyledRow>
                )}
              </StyledItem>
            );
          })}
        </StyledList>
      )}

      <PunchupQueueEntry />

      {trainedToday && (
        <Card style={{ padding: "14px 16px" }}>
          <StyledLine>Treino de hoje feito. O próximo da fila fica para amanhã.</StyledLine>
        </Card>
      )}

      <Card style={{ display: "flex", flexDirection: "column", gap: 10, padding: 16 }}>
        <Eyebrow as="h2" style={{ margin: 0 }}>
          Regras do encaixe com o boxe
        </Eyebrow>
        {[
          ...rules,
          `Meta: ${program.data?.weeklySessionTarget ?? 3} treinos na semana`,
          "Dia de boxe registrado: o app avisa para pegar mais leve",
          "Duas notas de boxe ≤ 5 seguidas: sugestão de cortar o circuito",
        ].map((line) => (
          <StyledRule key={line}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--lu-brand-text)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l5 5 9-10" />
            </svg>
            {line}
          </StyledRule>
        ))}
      </Card>

      <GlassSheet open={!!picked} onClose={() => setPicked(null)} title={picked ? workoutTitle(picked.name) : ""}>
        {picked && (
          <StyledSheet>
            {picked.reason && <StyledLine $warn>{picked.reason}. A regra de descanso é um aviso: você decide.</StyledLine>}
            {picked.state === "optional" && <StyledLine>Treino opcional: entra quando sobra energia.</StyledLine>}
            {picked.state === "pending" && <StyledLine>Fora da ordem da fila: o próximo continua sendo o marcado.</StyledLine>}
            {startDecision(running, picked.workoutId) === "continue" ? (
              <Button onClick={() => router.push("/train")}>Continuar treino {picked.label || workoutLetter(picked)}</Button>
            ) : (
              <>
                {running && <StyledLine $warn>Treino {runningLetter} em andamento: conclua antes de começar outro.</StyledLine>}
                <Button
                  onClick={() => {
                    const item = picked;
                    setPicked(null);
                    startItem(item);
                  }}
                  busy={isPending}
                  disabled={!!running}
                >
                  Começar o treino {picked.label || workoutLetter(picked)}
                </Button>
              </>
            )}
            <Button variant="secondary" onClick={() => router.push(`/program/workouts/${picked.workoutId}`)}>
              Ver e editar o treino
            </Button>
          </StyledSheet>
        )}
      </GlassSheet>
    </Screen>
  );
}

const StyledHead = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
  margin-top: 8px;
`;

const StyledList = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const StyledItem = styled.li<{ $state: QueueItem["state"] }>`
  border-radius: var(--lu-radius-lg);
  ${({ $state }) =>
    $state === "next"
      ? css`
          background: var(--lu-surface);
          border: 1.5px solid var(--lu-brand);
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 14px;
        `
      : $state === "optional"
        ? css`
            border: 1px dashed var(--lu-line-strong);
          `
        : css`
            background: var(--lu-surface);
            border: 1px solid var(--lu-line);
          `}
  ${({ $state }) => $state === "done" && "opacity: 0.7;"}
`;

const rowStyle = css`
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 16px;
  width: 100%;
  min-height: 72px;
`;

const StyledRow = styled.div`
  ${rowStyle}
`;

const StyledRowButton = styled.button`
  ${rowStyle}
  background: none;
  border: 0;
  color: inherit;
  text-align: left;
  cursor: pointer;
  border-radius: var(--lu-radius-lg);
`;

const StyledTop = styled.div`
  display: flex;
  align-items: center;
  gap: 14px;
`;

const StyledLetter = styled.span<{ $state: QueueItem["state"] }>`
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 10px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--lu-font-display);
  font-weight: 800;
  font-style: italic;
  font-size: 26px;
  ${({ $state }) =>
    $state === "next"
      ? "background: var(--lu-brand); color: var(--lu-on-brand);"
      : $state === "done"
        ? "background: var(--lu-line); color: var(--lu-text);"
        : $state === "optional"
          ? "border: 1px dashed var(--lu-line-strong); color: var(--lu-text-2);"
          : "border: 1px solid var(--lu-line-strong); color: var(--lu-text);"}
`;

const StyledInfo = styled.div`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const StyledName = styled.span<{ $big?: boolean }>`
  font-weight: 600;
  font-size: ${({ $big }) => ($big ? 16 : 15)}px;
`;

const StyledLine = styled.span<{ $warn?: boolean }>`
  font-size: 13px;
  color: ${({ $warn }) => ($warn ? "var(--lu-warn)" : "var(--lu-text-2)")};
  line-height: 1.4;
`;

const StyledRule = styled.div`
  display: flex;
  gap: 10px;
  font-size: 14px;
  line-height: 1.35;
  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const StyledSheet = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-bottom: 8px;
`;
