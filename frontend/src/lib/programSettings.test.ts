import { describe, expect, it } from "vitest";

import type { Program } from "@/types";

import { formFromProgram, queueLetter, toUpsertPayload, validateForm } from "./programSettings";

const program: Program = {
  _id: "p",
  active: true,
  name: "Plano",
  startDate: "2026-11-30T00:00:00-03:00",
  cycleWeeks: 5,
  weeks: [{ week: 1, rirMin: 2, rirMax: 3, volumeMultiplier: 1, _id: "x" } as Program["weeks"][number]],
  rotation: ["a", "b", "c"],
  optional: ["d"],
  restRules: [
    { workoutIds: ["c", "a"], minHours: 48 },
    { workoutIds: ["b", "d"], minHours: 24 },
  ],
};

describe("formulário do programa", () => {
  it("lê o programa existente (dia de SP, regra A–C em qualquer ordem)", () => {
    expect(formFromProgram(program, "2026-12-08")).toEqual({
      startDate: "2026-11-30",
      rotation: ["a", "b", "c"],
      optional: "d",
      minGapFirstThird: true,
    });
    expect(formFromProgram(null, "2026-12-08")).toMatchObject({ startDate: "2026-12-08", rotation: [] });
  });

  it("valida fila vazia e opcional repetido", () => {
    const form = formFromProgram(program, "2026-12-08");
    expect(validateForm(form)).toBeNull();
    expect(validateForm({ ...form, rotation: [] })).toMatch(/fila/);
    expect(validateForm({ ...form, optional: "a" })).toMatch(/opcional/);
  });

  it("payload preserva ciclo, semanas e outras regras; troca a regra A–C pela nova fila", () => {
    const form = { ...formFromProgram(program, "2026-12-08"), rotation: ["b", "a", "c"] };
    const payload = toUpsertPayload(form, program, true);
    expect(payload.cycleWeeks).toBe(5);
    expect(payload.weeks).toEqual([{ week: 1, rirMin: 2, rirMax: 3, volumeMultiplier: 1 }]);
    expect(payload.restRules).toEqual([
      { workoutIds: ["b", "d"], minHours: 24 },
      { workoutIds: ["b", "c"], minHours: 48 },
    ]);
    expect(payload.optional).toEqual(["d"]);
  });

  it("desligar a regra de 48 h tira só ela", () => {
    const form = { ...formFromProgram(program, "2026-12-08"), minGapFirstThird: false };
    expect(toUpsertPayload(form, program, false).restRules).toEqual([{ workoutIds: ["b", "d"], minHours: 24 }]);
  });

  it("programa novo sem cycleWeeks (usa o padrão do backend)", () => {
    const payload = toUpsertPayload(
      { startDate: "2026-12-08", rotation: ["a", "b"], optional: null, minGapFirstThird: true },
      null,
      true,
    );
    expect(payload).toEqual({ startDate: "2026-12-08", rotation: ["a", "b"], optional: [], restRules: [], active: true });
  });

  it("letras da fila", () => {
    expect([0, 1, 2, 3].map(queueLetter)).toEqual(["A", "B", "C", "D"]);
  });
});
