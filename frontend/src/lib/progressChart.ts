import type { ProgressPoint } from "@/types/insights";

export type ProgressMetric = "load" | "e1rm";

export interface ChartGeometry {
  points: Array<{ x: number; y: number; deload: boolean; value: number; last: boolean }>;
  polyline: string;
  deloadBands: Array<{ x: number; width: number }>;
  cycleLabels: Array<{ x: number; label: string }>;
  grid: { y: number; value: number } | null;
  baseline: number;
}

export function metricValue(point: Pick<ProgressPoint, "bestSet" | "e1rm">, metric: ProgressMetric): number | null {
  if (metric === "e1rm") return point.e1rm ?? null;
  return point.bestSet?.weight ?? null;
}

/**
 * Geometria do gráfico do Progresso (Progresso.dc.html): uma marca por
 * sessão, faixas nas semanas de deload e rótulo do ciclo no meio das sessões
 * dele. Sem biblioteca: SVG puro, leve no celular.
 */
export function buildProgressChart(
  sessions: ProgressPoint[],
  metric: ProgressMetric,
  width: number,
  height: number,
  bottomPad = 20,
): ChartGeometry | null {
  const valued = sessions
    .map((s) => ({ s, v: metricValue(s, metric) }))
    .filter((p): p is { s: ProgressPoint; v: number } => p.v !== null);
  if (valued.length === 0) return null;

  const plotH = height - bottomPad;
  const values = valued.map((p) => p.v);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || Math.max(1, max * 0.1);
  const lo = min - span * 0.25;
  const hi = max + span * 0.25;
  const step = valued.length > 1 ? (width - 20) / (valued.length - 1) : 0;
  const xAt = (i: number) => (valued.length > 1 ? 10 + i * step : width / 2);
  const yAt = (v: number) => Math.round((plotH - ((v - lo) / (hi - lo)) * plotH) * 10) / 10;

  const points = valued.map((p, i) => ({
    x: Math.round(xAt(i) * 10) / 10,
    y: yAt(p.v),
    deload: p.s.deload,
    value: p.v,
    last: i === valued.length - 1,
  }));

  const bandW = Math.max(16, Math.min(28, step || 28));
  const deloadBands = points.filter((p) => p.deload).map((p) => ({ x: Math.round((p.x - bandW / 2) * 10) / 10, width: bandW }));

  const byCycle = new Map<number, number[]>();
  valued.forEach((p, i) => {
    if (p.s.cycle === null || p.s.cycle === undefined) return;
    byCycle.set(p.s.cycle, [...(byCycle.get(p.s.cycle) ?? []), points[i].x]);
  });
  const cycleLabels = Array.from(byCycle.entries())
    .sort(([a], [b]) => a - b)
    .map(([cycle, xs]) => ({ x: Math.round(((Math.min(...xs) + Math.max(...xs)) / 2) * 10) / 10, label: `C${cycle}` }));

  const mid = Math.round((lo + hi) / 2 / 5) * 5;
  const grid = mid > lo && mid < hi ? { y: yAt(mid), value: mid } : null;

  return {
    points,
    polyline: points.map((p) => `${p.x},${p.y}`).join(" "),
    deloadBands,
    cycleLabels,
    grid,
    baseline: plotH,
  };
}

/** "+12,5 kg desde o C1" (ou desde a primeira sessão sem ciclos). */
export function gainLabel(sessions: ProgressPoint[], metric: ProgressMetric): string | null {
  const valued = sessions.filter((s) => metricValue(s, metric) !== null);
  if (valued.length < 2) return null;
  const first = metricValue(valued[0], metric)!;
  const best = Math.max(...valued.map((s) => metricValue(s, metric)!));
  const diff = Math.round((best - first) * 10) / 10;
  if (diff <= 0) return null;
  const since = valued[0].cycle ? `desde o C${valued[0].cycle}` : "desde a primeira sessão";
  return `+${String(diff).replace(".", ",")} kg ${since}`;
}

/** Barra de séries por músculo: escala até 16 séries; meta 10–12 tracejada. */
export function weeklyBar(sets: number, target: { min: number; max: number }, scaleMax = 16) {
  const max = Math.max(scaleMax, target.max + 4, sets);
  return {
    fillPct: Math.round((Math.min(sets, max) / max) * 1000) / 10,
    targetLeftPct: Math.round((target.min / max) * 1000) / 10,
    targetWidthPct: Math.round(((target.max - target.min) / max) * 1000) / 10,
  };
}
