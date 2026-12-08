import { describe, expect, it } from "vitest";

import type { ApiWorkoutExercise } from "@/types/workoutEditor";

import {
  emptyExerciseForm,
  exerciseFormFrom,
  measureTypeOf,
  moved,
  setSummary,
  toCreatePayload,
  toUpdatePayload,
  validateExerciseForm,
  withMeasure,
} from "./workoutForm";

const squat: ApiWorkoutExercise = {
  _id: "e1",
  name: "Agachamento livre",
  muscleGroup: "Perna",
  isMain: true,
  measureType: "load_reps",
  series: [
    { type: "warmup", repsMin: 8, repsMax: 8, suggestedWeight: 40 },
    { type: "drop", repsMin: 4, repsMax: 6, rirTarget: 2, restTime: 150, suggestedWeight: 100 },
  ],
};

describe("formulário de exercício do treino", () => {
  it("lê o exercício mantendo os tipos reais (drop não vira trabalho)", () => {
    const form = exerciseFormFrom(squat);
    expect(form).toMatchObject({ measureType: "load_reps", isMain: true, perSide: false, groupId: "" });
    expect(form.sets[1]).toEqual({ type: "drop", repsMin: 4, repsMax: 6, durationSec: null, distanceM: null, load: 100, rir: 2, restSec: 150 });
    expect(toUpdatePayload(form).sets[1]).toEqual({ type: "drop", repsMin: 4, repsMax: 6, load: 100, rir: 2, restSec: 150, perSide: false });
  });

  it("deduz a medida de dados antigos e troca a medida sem levar campos de outra", () => {
    expect(measureTypeOf({ series: [{ type: "work", durationSec: 20 }] })).toBe("time");
    expect(measureTypeOf({ series: [{ type: "work", distanceM: 200 }] })).toBe("distance");
    expect(measureTypeOf({ series: [{ type: "work", repsMin: 5 }] })).toBe("load_reps");

    const time = withMeasure(exerciseFormFrom(squat), "time");
    expect(time.sets[1]).toMatchObject({ type: "drop", repsMin: null, durationSec: 30, load: null, rir: 2, restSec: 150 });
    expect(toUpdatePayload(time).sets[1]).toEqual({ type: "drop", durationSec: 30, rir: 2, restSec: 150, perSide: false });
    const bw = withMeasure(exerciseFormFrom(squat), "bodyweight_reps");
    expect(bw.sets[1]).toMatchObject({ repsMin: 4, repsMax: 6, load: null });
  });

  it("circuito, por lado e personalizado pelo nome", () => {
    const form = { ...emptyExerciseForm(), name: " Pallof press ", muscleGroup: "Core", perSide: true, groupId: "c1", rounds: 3, restBetweenRoundsSec: 60 };
    const payload = toCreatePayload(form);
    expect(payload).toMatchObject({ exercise: "Pallof press", muscleGroup: "Core", groupId: "c1", rounds: 3, restBetweenRoundsSec: 60, perSide: true });
    expect(payload.sets[0]).toMatchObject({ perSide: true, repsMin: 8, repsMax: 12 });
    // Sem circuito: o create não manda groupId; o update manda "" para tirar.
    const solo = { ...form, groupId: "" };
    expect(toCreatePayload(solo)).not.toHaveProperty("groupId");
    expect(toCreatePayload(solo)).not.toHaveProperty("rounds");
    expect(toUpdatePayload(solo).groupId).toBe("");
  });

  it("valida nome, grupo, faixas e RIR", () => {
    const ok = { ...emptyExerciseForm(), name: "Remada", muscleGroup: "Costas" };
    expect(validateExerciseForm(ok)).toBeNull();
    expect(validateExerciseForm({ ...ok, name: " " })).toMatch(/nome/);
    expect(validateExerciseForm({ ...ok, name: " " }, { requireName: false })).toBeNull();
    expect(validateExerciseForm({ ...ok, muscleGroup: "" })).toMatch(/grupo/);
    expect(validateExerciseForm({ ...ok, sets: [{ ...ok.sets[0], repsMin: 10, repsMax: 8 }] })).toMatch(/menor/);
    expect(validateExerciseForm({ ...ok, sets: [{ ...ok.sets[0], rir: 1.5 }] })).toMatch(/RIR/);
    expect(validateExerciseForm({ ...withMeasure(ok, "time"), sets: [{ ...withMeasure(ok, "time").sets[0], durationSec: null }] })).toMatch(/tempo/);
    expect(validateExerciseForm({ ...ok, groupId: "c", rounds: 30 })).toMatch(/Voltas/);
  });

  it("resumo da série e reordenação", () => {
    expect(setSummary(squat.series[1])).toBe("4–6 reps · 100 kg · RIR 2 · 150 s");
    expect(setSummary({ type: "work", durationSec: 20 }, true)).toBe("20 s por lado");
    expect(moved(["a", "b", "c"], 2, -1)).toEqual(["a", "c", "b"]);
    expect(moved(["a", "b"], 0, -1)).toEqual(["a", "b"]);
  });
});
