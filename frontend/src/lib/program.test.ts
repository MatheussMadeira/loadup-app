import { describe, expect, it } from "vitest";

import type { Exercise, Series } from "@/types";

import {
  buildLocalSession,
  executionOrder,
  nextStepIndex,
  expandCircuit,
  measureOf,
  programPlanCards,
  recordParts,
  recordVolume,
  seriesGoalLabel,
  uniqueWarnings,
  warningText,
  weekdayOf,
} from "./program";

const reps = (min: number, max = min): Series => ({ type: "working", repsMin: min, repsMax: max });
const ex = (name: string, series: Series[], extra: Partial<Exercise> = {}): Exercise => ({
  _id: name,
  name,
  muscleGroup: "Peito",
  series,
  ...extra,
});

describe("measureOf / seriesGoalLabel", () => {
  it("reps, tempo, distância e por lado", () => {
    expect(measureOf(reps(8, 12))).toBe("reps");
    const time = { type: "working", durationSec: 45 } as Series;
    const dist = { type: "working", distanceM: 200, perSide: true } as Series;
    expect(measureOf(time)).toBe("time");
    expect(measureOf(dist)).toBe("distance");
    expect(seriesGoalLabel(reps(8, 12))).toBe("8–12 reps");
    expect(seriesGoalLabel({ ...reps(10), perSide: true })).toBe("10 reps por lado");
    expect(seriesGoalLabel(time)).toBe("45 s");
    expect(seriesGoalLabel(dist)).toBe("200 m por lado");
  });

  it("série com reps e tempo continua sendo de reps", () => {
    expect(measureOf({ repsMin: 10, durationSec: 30 })).toBe("reps");
  });
});

describe("executionOrder", () => {
  it("sem circuito: exercício por exercício", () => {
    const steps = executionOrder([ex("a", [reps(8), reps(8)]), ex("b", [reps(10)])]);
    expect(steps).toEqual([
      { exerciseIndex: 0, seriesIndex: 0 },
      { exerciseIndex: 0, seriesIndex: 1 },
      { exerciseIndex: 1, seriesIndex: 0 },
    ]);
  });

  it("circuito: volta por volta entre os exercícios do grupo", () => {
    const list = [
      ex("supino", [reps(8)]),
      expandCircuit(ex("burpee", [reps(10)], { groupId: "c1", rounds: 2 })),
      expandCircuit(ex("prancha", [{ type: "working", durationSec: 30 } as Series], { groupId: "c1", rounds: 2 })),
      ex("rosca", [reps(12)]),
    ];
    expect(list[1].series).toHaveLength(2);
    expect(executionOrder(list)).toEqual([
      { exerciseIndex: 0, seriesIndex: 0 },
      { exerciseIndex: 1, seriesIndex: 0, round: 1, rounds: 2 },
      { exerciseIndex: 2, seriesIndex: 0, round: 1, rounds: 2 },
      { exerciseIndex: 1, seriesIndex: 1, round: 2, rounds: 2 },
      { exerciseIndex: 2, seriesIndex: 1, round: 2, rounds: 2 },
      { exerciseIndex: 3, seriesIndex: 0 },
    ]);
  });

  it("expandCircuit não mexe em exercício fora de circuito", () => {
    const plain = ex("a", [reps(8)], { rounds: 3 });
    expect(expandCircuit(plain)).toBe(plain);
  });
});

describe("recordParts / recordVolume", () => {
  const base = { _id: "r", exerciseName: "x", seriesType: "working" as const, seriesOrder: 1, restTime: 60 };
  it("série de tempo não vira NaN", () => {
    const rec = { ...base, durationSec: 40 };
    expect(recordVolume(rec)).toBe(0);
    expect(recordParts(rec).map((p) => p.value + p.unit)).toEqual(["40 s", "60s desc."]);
  });
  it("série de reps", () => {
    const rec = { ...base, weight: 50, repsCompleted: 10 };
    expect(recordVolume(rec)).toBe(500);
    expect(recordParts(rec).map((p) => p.value + p.unit)).toEqual(["50kg", "10 reps", "60s desc."]);
  });
});

describe("avisos", () => {
  it("texto pelo code e sem repetir", () => {
    const low = { code: "boxing_low_ratings" as const, message: "api", level: 2 as const, count: 3 };
    expect(warningText(low)).toMatch(/acessórios/);
    expect(
      warningText({ ...low, message: "3 notas de boxe ≤ 5 seguidas: corte o circuito do C e os acessórios" }),
    ).toBe("3 notas baixas seguidas no boxe: corte o circuito do C e os acessórios.");
    expect(warningText({ ...low, level: 1, count: 2, message: "2 notas de boxe ≤ 5 seguidas: corte o circuito do A e do X" })).toBe(
      "2 notas baixas seguidas no boxe: corte o circuito do A e do X.",
    );
    expect(warningText({ ...low, level: 1, count: 2, message: "2 notas de boxe ≤ 5 seguidas: corte o circuito" })).toBe(
      "2 notas baixas seguidas no boxe: corte o circuito.",
    );
    expect(
      warningText({ code: "min_gap", message: "api", otherWorkoutName: "A", minHours: 48, hoursSince: 30 }),
    ).toBe("Menos de 48 h desde o A (30 h).");
    const today = { code: "already_trained_today" as const, message: "x" };
    expect(uniqueWarnings([today], [today, low])).toEqual([today, low]);
  });
});

describe("sessão local", () => {
  it("monta a sessão do início offline", () => {
    expect(weekdayOf("2026-12-08")).toBe("tuesday");
    const s = buildLocalSession({
      clientId: "abc12345",
      userId: "u",
      date: "2026-12-08",
      workoutId: "w",
      workoutName: "A",
      createdAt: 0,
    });
    expect(s._id).toBe("local:abc12345");
    expect(s.dayOfWeek).toBe("tuesday");
    expect(s.workoutName).toBe("A");
    expect(s.records).toEqual([]);
  });
});

describe("workoutTitle", () => {
  it("prefixa só rótulos curtos; nome livre fica como está", async () => {
    const { workoutTitle } = await import("./program");
    expect(workoutTitle("A")).toBe("Treino A");
    expect(workoutTitle("Treino B")).toBe("Treino B");
    expect(workoutTitle("Sup")).toBe("Treino Sup");
    expect(workoutTitle("Força inferior + puxar")).toBe("Força inferior + puxar");
  });
});

describe("plannedSeriesLabel / homeSession", () => {
  it("mostra o corte do deload", async () => {
    const { plannedSeriesLabel } = await import("./program");
    expect(plannedSeriesLabel({ series: [1, 2, 3], plannedWorkingSets: 2, originalWorkingSets: 3 })).toBe(
      "3 séries (trabalho 2 de 3)",
    );
    expect(plannedSeriesLabel({ series: [1], plannedWorkingSets: 1, originalWorkingSets: 1 })).toBe("1 série");
    expect(plannedSeriesLabel({ series: [1], groupId: "c", rounds: 2, originalRounds: 3 })).toBe("2 voltas (de 3)");
  });

  it("prefere a sessão local de hoje à do servidor", async () => {
    const { homeSession, buildLocalSession } = await import("./program");
    const local = buildLocalSession({
      clientId: "abc12345",
      userId: "u",
      date: "2026-12-08",
      workoutId: "w",
      workoutName: "A",
      createdAt: 0,
    });
    expect(homeSession(local, null, "2026-12-08")).toBe(local);
    expect(homeSession(local, null, "2026-12-09")).toBeNull();
    expect(homeSession({ ...local, workoutId: null }, null, "2026-12-08")).toBeNull();
  });
});

describe("recordValueText", () => {
  it("reps, tempo e distância", async () => {
    const { recordValueText } = await import("./program");
    expect(recordValueText({ weight: 40, repsCompleted: 10 })).toBe("40 kg × 10 rep");
    expect(recordValueText({ durationSec: 45 })).toBe("45 s");
    expect(recordValueText({ distanceM: 200, weight: 16 })).toBe("200 m · 16 kg");
  });
});

describe("recordUpdatePayload", () => {
  it("reps: carga e reps com os limites; tempo e distância: só o que a série mede", async () => {
    const { recordUpdatePayload, recordMeasure } = await import("./program");
    const input = { weight: "0", reps: "300", rest: "90", amount: "45" };
    expect(recordUpdatePayload({ weight: 40 }, input, 0.5)).toEqual({ weight: 0.5, repsCompleted: 200, restTime: 90 });
    expect(recordUpdatePayload({ durationSec: 30 }, input, 0)).toEqual({ durationSec: 45, restTime: 90 });
    expect(recordUpdatePayload({ distanceM: 30, weight: 24 }, { ...input, amount: "40.5" }, 0)).toEqual({
      weight: 0,
      distanceM: 40.5,
      restTime: 90,
    });
    expect(recordUpdatePayload({ durationSec: 30 }, { ...input, amount: "99999", weight: "10" }, 0)).toEqual({
      weight: 10,
      durationSec: 3600,
      restTime: 90,
    });
    expect(recordMeasure({ distanceM: 10 })).toBe("distance");
  });
});

describe("aba Plano no modo programa", () => {
  const option = (name: string, extra: Record<string, unknown> = {}) =>
    ({
      workoutId: `w-${name}`,
      name,
      optional: false,
      isNext: false,
      lastDoneAt: null,
      warnings: [],
      exercises: [ex("Supino", [reps(8, 10), reps(8, 10), reps(8, 10)])],
      ...extra,
    }) as never;

  it("treinos na ordem da fila, opcional por último, com as séries da semana", () => {
    const cards = programPlanCards({
      options: [option("D", { optional: true }), option("A", { isNext: true }), option("B")],
    });
    expect(cards.map((c) => [c.title, c.tags])).toEqual([
      ["Treino A", ["próximo"]],
      ["Treino B", []],
      ["Treino D", ["opcional"]],
    ]);
    expect(cards[0].exercises[0]).toMatchObject({ name: "Supino", series: "3 séries" });
  });

  it("sem treinos: lista vazia", () => {
    expect(programPlanCards({ options: [] })).toEqual([]);
  });
});

describe("nextStepIndex (pular exercício)", () => {
  it("pula todas as etapas dos exercícios pulados, inclusive nas voltas do circuito", () => {
    const steps = [
      { exerciseIndex: 0, seriesIndex: 0 },
      { exerciseIndex: 0, seriesIndex: 1 },
      { exerciseIndex: 1, seriesIndex: 0, round: 1, rounds: 2 },
      { exerciseIndex: 2, seriesIndex: 0, round: 1, rounds: 2 },
      { exerciseIndex: 1, seriesIndex: 1, round: 2, rounds: 2 },
      { exerciseIndex: 2, seriesIndex: 1, round: 2, rounds: 2 },
    ];
    expect(nextStepIndex(steps, 0, new Set())).toBe(1);
    expect(nextStepIndex(steps, 0, new Set([0]))).toBe(2);
    expect(nextStepIndex(steps, 2, new Set([1]))).toBe(3);
    expect(nextStepIndex(steps, 3, new Set([1]))).toBe(5);
    expect(nextStepIndex(steps, 3, new Set([1, 2]))).toBe(-1);
    expect(nextStepIndex(steps, 5, new Set())).toBe(-1);
  });
});
