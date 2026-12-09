import { describe, expect, it } from "vitest";

import type { Exercise, LoggedSet } from "@/types";

import {
  exerciseProgress,
  formatRest,
  lastTimeLine,
  loggedSummary,
  seriesChipText,
  setRows,
  targetLine,
  weightStepFor,
} from "./execution";

const exercise: Exercise = {
  _id: "e1",
  name: "Supino inclinado c/ halteres",
  muscleGroup: "Peito",
  series: [
    { type: "warmup", repsMin: 10, repsMax: 10 },
    { type: "work", repsMin: 5, repsMax: 6, rirTarget: 2, suggestedWeight: 26 },
    { type: "work", repsMin: 5, repsMax: 6, rirTarget: 2, suggestedWeight: 26 },
  ],
};

const rec = (order: number, extra: Partial<LoggedSet> = {}): LoggedSet => ({
  _id: `r${order}`,
  exerciseName: exercise.name,
  seriesType: "work",
  seriesOrder: order,
  restTime: 120,
  weight: 26,
  repsCompleted: 6,
  ...extra,
});

describe("execução", () => {
  it("passo da carga pelo nome do exercício", () => {
    expect(weightStepFor({ name: "Supino inclinado c/ halteres" })).toBe(2);
    expect(weightStepFor({ name: "Kettlebell swing" })).toBe(4);
    expect(weightStepFor({ name: "Agachamento livre na barra" })).toBe(2.5);
  });

  it("weightStepFor usa o incremento do exercício quando preenchido", () => {
    expect(weightStepFor({ name: "Supino inclinado c/ halteres", increment: 1 })).toBe(1);
    expect(weightStepFor({ name: "Agachamento livre na barra", increment: 5 })).toBe(5);
    expect(weightStepFor({ name: "Kettlebell swing", increment: null })).toBe(4);
    expect(weightStepFor({ name: "Kettlebell swing", increment: 0 })).toBe(4);
    // Peso do corpo: o incremento é +1 rep, não 1 kg.
    expect(weightStepFor({ name: "Barra fixa", increment: 1, measureType: "bodyweight_reps" })).toBe(2.5);
    expect(weightStepFor({ name: "Supino", increment: 1.25, measureType: "load_reps" })).toBe(1.25);
  });

  it("linha do alvo", () => {
    expect(targetLine(exercise.series[1], 150)).toBe("ALVO 5–6 · RIR 2 · DESCANSO 2:30 MIN");
    expect(targetLine({ type: "work", repsMin: 8, repsMax: 8, perSide: true }, 60, 3)).toBe(
      "ALVO 8 POR LADO · RIR 3 · DESCANSO 1 MIN",
    );
    expect(targetLine({ type: "work", repsMin: undefined as unknown as number, repsMax: undefined as unknown as number, durationSec: 45 }, 0)).toBe(
      "ALVO 45 S",
    );
    expect(formatRest(75)).toBe("1:15 MIN");
    expect(formatRest(45)).toBe("45 S");
  });

  it("chip da série", () => {
    expect(seriesChipText(exercise.series[1], 2, 4)).toBe("TRABALHO · SÉRIE 3 DE 4");
    expect(seriesChipText(exercise.series[1], 0, 1, { round: 2, rounds: 3 })).toBe("TRABALHO · VOLTA 2/3");
  });

  it("linhas: aquecimento A, feitas com check, atual 'agora', futuras com a meta", () => {
    const rows = setRows(exercise, [rec(1, { seriesType: "warmup", weight: 12, repsCompleted: 10 })], 1);
    expect(rows.map((r) => r.marker)).toEqual(["A", "1", "2"]);
    expect(rows[0]).toMatchObject({ status: "done", main: "12 kg × 10", meta: "aquec.", markerTone: "data" });
    expect(rows[1]).toMatchObject({ status: "current", main: "agora", meta: "RIR 2" });
    expect(rows[2]).toMatchObject({ status: "future", main: "26 kg × 5–6" });
  });

  it("resumo de série registrada", () => {
    expect(loggedSummary(rec(1, { weight: 22.5, repsCompleted: 8 }))).toBe("22,5 kg × 8");
    expect(loggedSummary(rec(1, { weight: 0, repsCompleted: 12 }))).toBe("12 reps");
    expect(loggedSummary(rec(1, { weight: undefined, repsCompleted: undefined, durationSec: 45 }))).toBe("45 s");
  });

  it("progresso por exercício", () => {
    const other: Exercise = { ...exercise, _id: "e2", name: "Remada", series: [exercise.series[1]] };
    expect(exerciseProgress([exercise, other], [rec(1), rec(2), rec(3)], 1)).toEqual(["done", "current"]);
  });

  it("última vez com a sugestão de subir", () => {
    expect(lastTimeLine({ weight: 24, reps: 6 }, 26)).toEqual({ text: "Última vez: 24 kg × 6", hint: "subir para 26" });
    expect(lastTimeLine({ weight: 24, reps: 6 }, 24)?.hint).toBeNull();
    expect(lastTimeLine(null, 26)).toBeNull();
  });
});
