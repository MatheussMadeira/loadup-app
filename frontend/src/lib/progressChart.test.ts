import { describe, expect, it } from "vitest";

import type { ProgressPoint } from "@/types/insights";

import { buildProgressChart, gainLabel, weeklyBar } from "./progressChart";

const p = (weight: number, cycle: number | null, deload = false, e1rm: number | null = null): ProgressPoint => ({
  sessionId: String(weight),
  date: "2026-01-01",
  day: "2026-01-01",
  workoutName: null,
  deload,
  cycle,
  week: 1,
  cycleLabel: null,
  sets: 3,
  workSets: 3,
  bestSet: { weight, reps: 5 },
  e1rm,
  volume: 0,
});

describe("gráfico do progresso", () => {
  const sessions = [p(85, 1), p(90, 1), p(90, 1, true), p(95, 2), p(97.5, 2)];

  it("uma marca por sessão, faixa no deload, rótulos de ciclo", () => {
    const g = buildProgressChart(sessions, "load", 318, 150)!;
    expect(g.points).toHaveLength(5);
    expect(g.deloadBands).toHaveLength(1);
    expect(g.cycleLabels.map((c) => c.label)).toEqual(["C1", "C2"]);
    // carga maior fica mais alta (y menor)
    expect(g.points[4].y).toBeLessThan(g.points[0].y);
    expect(g.points[4].last).toBe(true);
  });

  it("e1RM ignora sessões sem estimativa", () => {
    const g = buildProgressChart([p(85, 1, false, 99), p(90, 1, false, null)], "e1rm", 300, 150)!;
    expect(g.points).toHaveLength(1);
    expect(buildProgressChart([p(85, 1)], "e1rm", 300, 150)).toBeNull();
  });

  it("ganho desde o primeiro ciclo", () => {
    expect(gainLabel(sessions, "load")).toBe("+12,5 kg desde o C1");
    expect(gainLabel([p(90, null), p(92, null)], "load")).toBe("+2 kg desde a primeira sessão");
    expect(gainLabel([p(90, 1)], "load")).toBeNull();
  });

  it("barra semanal com a meta 10–12", () => {
    expect(weeklyBar(11, { min: 10, max: 12 })).toEqual({ fillPct: 68.8, targetLeftPct: 62.5, targetWidthPct: 12.5 });
  });
});
