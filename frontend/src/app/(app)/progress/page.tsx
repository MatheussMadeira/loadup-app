"use client";

import { useEffect, useMemo, useState } from "react";
import styled from "styled-components";

import { BigNumber, Card, DisplayTitle, Eyebrow, Screen, Segmented, Skeleton } from "@/components/ui";
import { CountUp } from "@/components/motion/CountUp";
import { useExerciseProgress, useHistory, useWeeklySets } from "@/hooks/useInsights";
import { useProgram, useWorkouts } from "@/hooks/useProgram";
import { useProgressionChart } from "@/hooks/useProgression";
import { useTrainingSheet } from "@/hooks/useTrainingSheet";
import { formatNumberBR } from "@/lib/execution";
import { todayIso } from "@/lib/formatDate";
import { filterPills, progressPills } from "@/lib/progressPills";
import { buildProgressChart, gainLabel, metricValue, ProgressMetric, weeklyBar } from "@/lib/progressChart";
import type { ProgressPoint } from "@/types/insights";

import MonthlyHistory from "./components/MonthlyHistory";

const CHART_W = 318;
const CHART_H = 150;

/** Progresso (Progresso.dc.html): melhor série por sessão, séries na semana, calendário. */
export default function ProgressPage() {
  const program = useProgram();
  const active = !!program.data?.active;
  const workouts = useWorkouts(active);
  const sheet = useTrainingSheet();
  const weekly = useWeeklySets();

  // Pílulas: todo exercício com série de trabalho no último ano, principais
  // do programa primeiro (sem histórico, os do plano).
  const yearRange = useMemo(() => {
    const to = todayIso();
    const d = new Date(`${to}T12:00:00`);
    d.setDate(d.getDate() - 365);
    return { from: d.toISOString().slice(0, 10), to };
  }, []);
  const history = useHistory(yearRange.from, yearRange.to);
  const planned = useMemo(() => {
    const list: Array<{ name: string; exerciseId?: string | null; isMain?: boolean }> = [];
    if (active) {
      const order = program.data?.rotation ?? [];
      const sorted = [...(workouts.data ?? [])].sort((a, b) => {
        const ia = order.indexOf(a._id);
        const ib = order.indexOf(b._id);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      sorted.forEach((w) => w.exercises.forEach((e) => list.push({ name: e.name, exerciseId: e.exerciseId, isMain: !!(e as { isMain?: boolean }).isMain })));
    } else {
      sheet.data?.days.forEach((d) => d.status === "training" && d.exercises.forEach((e) => list.push({ name: e.name, exerciseId: e.exerciseId })));
    }
    return list;
  }, [active, workouts.data, sheet.data, program.data?.rotation]);
  const pills = useMemo(() => progressPills(history.data?.sessions ?? [], planned), [history.data, planned]);
  const [query, setQuery] = useState("");
  const shownPills = useMemo(() => filterPills(pills, query), [pills, query]);

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  useEffect(() => {
    if (pills.length && (!selectedKey || !pills.some((p) => p.key === selectedKey))) setSelectedKey(pills[0].key);
  }, [pills, selectedKey]);
  const selected = pills.find((p) => p.key === selectedKey) ?? null;

  const [metric, setMetric] = useState<ProgressMetric>("load");
  const progress = useExerciseProgress(selected?.exerciseId ?? null);
  // Exercício sem id do catálogo (ficha antiga): o gráfico de carga por nome.
  const legacy = useProgressionChart(selected && !selected.exerciseId ? selected.name : "", "work");

  const sessions: ProgressPoint[] = useMemo(() => {
    if (selected?.exerciseId) return progress.data?.sessions ?? [];
    return (legacy.data?.chartData ?? []).map((pt, i) => ({
      sessionId: String(i),
      date: pt.date,
      day: pt.date.slice(0, 10),
      workoutName: null,
      deload: false,
      cycle: null,
      week: null,
      cycleLabel: null,
      sets: 0,
      workSets: 0,
      bestSet: { weight: pt.weight, reps: pt.reps },
      e1rm: null,
      volume: 0,
    }));
  }, [selected?.exerciseId, progress.data, legacy.data]);

  const e1rmAvailable = !!selected?.exerciseId;
  const effectiveMetric: ProgressMetric = e1rmAvailable ? metric : "load";
  const chart = buildProgressChart(sessions, effectiveMetric, CHART_W, CHART_H);
  const latest = [...sessions].reverse().find((s) => metricValue(s, effectiveMetric) !== null) ?? null;
  const gain = gainLabel(sessions, effectiveMetric);
  const loadingChart = selected?.exerciseId ? progress.isLoading : legacy.isLoading;

  const loadingPills = (history.isLoading && !history.data) || program.isLoading;

  return (
    <Screen className="lu-stagger">
      <DisplayTitle $size={48} style={{ marginTop: 8 }}>
        Progresso
      </DisplayTitle>

      {loadingPills ? (
        <Skeleton $h={40} $radius={999} />
      ) : pills.length === 0 ? (
        <Card>
          <Eyebrow>Sem exercícios ainda</Eyebrow>
          <StyledMuted>Monte seus treinos e registre as primeiras séries: o progresso aparece aqui.</StyledMuted>
        </Card>
      ) : (
        <>
          {pills.length > 6 && (
            <StyledSearch
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Buscar entre ${pills.length} exercícios`}
              aria-label="Buscar exercício"
            />
          )}
          <StyledPills role="group" aria-label="Exercícios">
          {shownPills.length === 0 && <StyledMuted>Nenhum exercício com esse nome.</StyledMuted>}
          {shownPills.map((pill) => (
            <StyledPill
              key={pill.key}
              type="button"
              aria-pressed={pill.key === selectedKey}
              $selected={pill.key === selectedKey}
              onClick={() => setSelectedKey(pill.key)}
            >
              {pill.name}
            </StyledPill>
          ))}
          </StyledPills>
        </>
      )}

      {selected && (
        <Card style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <StyledRow>
            <Eyebrow as="h2" style={{ margin: 0 }}>
              Melhor série de trabalho
            </Eyebrow>
            {e1rmAvailable && (
              <div style={{ width: 140 }}>
                <Segmented
                  ariaLabel="Medida"
                  value={metric}
                  onChange={setMetric}
                  options={[
                    { value: "load", label: "Carga" },
                    { value: "e1rm", label: "e1RM" },
                  ]}
                />
              </div>
            )}
          </StyledRow>

          {loadingChart ? (
            <Skeleton $h={190} $radius={14} />
          ) : !chart || !latest ? (
            <StyledMuted>
              {effectiveMetric === "e1rm"
                ? "Sem estimativa ainda: o e1RM precisa de séries com até 10 reps (ou reps + RIR até 12)."
                : "Nenhuma série de trabalho registrada neste exercício."}
            </StyledMuted>
          ) : (
            <>
              <StyledValueRow>
                <BigNumber $size={48}>
                  <CountUp value={metricValue(latest, effectiveMetric)!} format={(n) => formatNumberBR(Math.round(n * 10) / 10)} />
                  <StyledUnit>
                    {effectiveMetric === "load" ? ` kg × ${latest.bestSet?.reps ?? ""}` : " kg"}
                  </StyledUnit>
                </BigNumber>
                {gain && <StyledGain>{gain}</StyledGain>}
              </StyledValueRow>
              <StyledChart
                viewBox={`0 0 ${CHART_W} ${CHART_H}`}
                role="img"
                aria-label={`${selected.name}: ${effectiveMetric === "load" ? "carga" : "e1RM"} de ${formatNumberBR(chart.points[0].value)} a ${formatNumberBR(chart.points[chart.points.length - 1].value)} kg em ${chart.points.length} sessões`}
              >
                {chart.deloadBands.map((b, i) => (
                  <rect key={i} x={b.x} y={0} width={b.width} height={chart.baseline} fill="var(--lu-surface-2)" />
                ))}
                <line x1={0} y1={chart.baseline} x2={CHART_W} y2={chart.baseline} stroke="var(--lu-line)" />
                {chart.grid && (
                  <>
                    <line x1={0} y1={chart.grid.y} x2={CHART_W} y2={chart.grid.y} stroke="var(--lu-line)" strokeDasharray="2 4" />
                    <text x={0} y={chart.grid.y - 6} fill="var(--lu-text-3)" fontFamily="var(--lu-font-mono)" fontSize={10}>
                      {chart.grid.value}
                    </text>
                  </>
                )}
                <polyline points={chart.polyline} fill="none" stroke="var(--lu-brand)" strokeWidth={2.5} strokeLinejoin="round" />
                {chart.points.map((pt, i) =>
                  pt.deload ? (
                    <circle key={i} cx={pt.x} cy={pt.y} r={3.5} fill="var(--lu-bg)" stroke="var(--lu-brand)" strokeWidth={2} />
                  ) : (
                    <circle key={i} cx={pt.x} cy={pt.y} r={pt.last ? 6 : 3.5} fill="var(--lu-brand)" />
                  ),
                )}
                {chart.cycleLabels.map((c) => (
                  <text key={c.label} x={c.x} y={CHART_H - 4} fill="var(--lu-text-2)" fontFamily="var(--lu-font-mono)" fontSize={11} textAnchor="middle">
                    {c.label}
                  </text>
                ))}
              </StyledChart>
              <StyledMuted>
                {chart.deloadBands.length > 0 ? "Faixas cinza: deload (mesma carga, menos séries). " : ""}
                Aquecimento e adaptação não entram.
              </StyledMuted>
            </>
          )}
        </Card>
      )}

      <Card style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <StyledRow>
          <Eyebrow as="h2" style={{ margin: 0 }}>
            Séries na semana
          </Eyebrow>
          {weekly.data && (
            <Eyebrow>
              meta {weekly.data.target.min}–{weekly.data.target.max}
            </Eyebrow>
          )}
        </StyledRow>
        {weekly.isLoading ? (
          <Skeleton $h={120} $radius={14} />
        ) : !weekly.data || weekly.data.muscles.length === 0 ? (
          <StyledMuted>Nenhuma série de trabalho nesta semana ainda.</StyledMuted>
        ) : (
          <>
            {weekly.data.muscles.map((m) => {
              const bar = weeklyBar(m.sets, weekly.data!.target);
              const below = m.status === "below";
              return (
                <StyledMuscleRow key={m.muscleGroup}>
                  <span>{m.muscleGroup}</span>
                  <StyledTrack aria-hidden="true">
                    <StyledTarget style={{ left: `${bar.targetLeftPct}%`, width: `${bar.targetWidthPct}%` }} />
                    <StyledFill style={{ width: `${bar.fillPct}%` }} $below={below} />
                  </StyledTrack>
                  <StyledCount $below={below} aria-label={`${m.sets} séries${below ? ", abaixo da meta" : ""}`}>
                    {formatNumberBR(m.sets)}
                  </StyledCount>
                </StyledMuscleRow>
              );
            })}
            <StyledMuted>Azul: abaixo da meta. A semana termina no domingo.</StyledMuted>
          </>
        )}
      </Card>

      <MonthlyHistory />
    </Screen>
  );
}

const StyledPills = styled.div`
  display: flex;
  gap: 8px;
  overflow-x: auto;
  margin: 0 -20px;
  padding: 0 20px 2px;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
`;

const StyledSearch = styled.input`
  height: 44px;
  padding: 0 14px;
  border-radius: 12px;
  border: 1px solid var(--lu-line);
  background: var(--lu-surface);
  color: var(--lu-text);
  font: inherit;
  font-size: 15px;

  &:focus-visible {
    outline: 2px solid var(--lu-brand);
    outline-offset: 1px;
  }
`;

const StyledPill = styled.button<{ $selected: boolean }>`
  flex-shrink: 0;
  height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  border: ${({ $selected }) => ($selected ? "0" : "1px solid var(--lu-line)")};
  background: ${({ $selected }) => ($selected ? "var(--lu-brand)" : "var(--lu-surface)")};
  color: ${({ $selected }) => ($selected ? "var(--lu-on-brand)" : "var(--lu-text)")};
  font-weight: ${({ $selected }) => ($selected ? 700 : 500)};
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
`;

const StyledRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
`;

const StyledValueRow = styled.div`
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 10px;
`;

const StyledUnit = styled.span`
  font-size: 20px;
  color: var(--lu-text-2);
`;

const StyledGain = styled.span`
  font-size: 14px;
  font-weight: 600;
  color: var(--lu-brand-text);
`;

const StyledChart = styled.svg`
  width: 100%;
  height: auto;
  overflow: visible;
`;

const StyledMuted = styled.p`
  margin: 0;
  font-size: 12px;
  color: var(--lu-text-2);
  line-height: 1.45;
`;

const StyledMuscleRow = styled.div`
  display: grid;
  grid-template-columns: 78px 1fr 28px;
  align-items: center;
  gap: 10px;
  font-size: 13px;
`;

const StyledTrack = styled.div`
  position: relative;
  height: 10px;
  border-radius: 5px;
  background: var(--lu-surface-2);
`;

const StyledTarget = styled.div`
  position: absolute;
  top: -3px;
  bottom: -3px;
  border: 1px dashed var(--lu-text-3);
  border-radius: 4px;
`;

const StyledFill = styled.div<{ $below: boolean }>`
  height: 100%;
  border-radius: 5px;
  background: ${({ $below }) => ($below ? "var(--lu-data)" : "var(--lu-brand)")};
`;

const StyledCount = styled.span<{ $below: boolean }>`
  font-family: var(--lu-font-mono);
  text-align: right;
  color: ${({ $below }) => ($below ? "var(--lu-data)" : "var(--lu-text)")};
`;
