import { describe, expect, it } from "vitest";

import type { Program } from "@/types";

import {
  addRestRule,
  addToRotation,
  cycleSummary,
  formFromProgram,
  makeOptional,
  removeFromProgram,
  resizeWeeks,
  sameForm,
  setDeload,
  setWeekRir,
  toUpsertPayload,
  validateForm,
} from "./programSettings";

const program: Program = {
  _id: "p",
  active: true,
  name: "Plano",
  startDate: "2026-11-30T00:00:00-03:00",
  cycleWeeks: 2,
  weeks: [
    { week: 2, rirMin: null, rirMax: null, volumeMultiplier: 0.6, _id: "y" } as Program["weeks"][number],
    { week: 1, rirMin: 2, rirMax: 3, volumeMultiplier: 1, _id: "x" } as Program["weeks"][number],
  ],
  rotation: ["a", "b", "c", "e", "f"],
  optional: ["d", "g"],
  restRules: [{ workoutIds: ["c", "a"], minHours: 48 }],
  weeklySessionTarget: 4,
};

describe("formulário do programa", () => {
  it("lê o programa: dia de SP, semanas em ordem e sem _id, vários opcionais, meta", () => {
    const form = formFromProgram(program, "2026-12-08");
    expect(form).toEqual({
      startDate: "2026-11-30",
      rotation: ["a", "b", "c", "e", "f"],
      optional: ["d", "g"],
      cycleWeeks: 2,
      weeks: [
        { week: 1, rirMin: 2, rirMax: 3, volumeMultiplier: 1 },
        { week: 2, rirMin: null, rirMax: null, volumeMultiplier: 0.6 },
      ],
      restRules: [{ workoutIds: ["c", "a"], minHours: 48 }],
      weeklySessionTarget: 4,
    });
    const fresh = formFromProgram(null, "2026-12-08");
    expect(fresh).toMatchObject({ startDate: "2026-12-08", rotation: [], optional: [], cycleWeeks: 4, restRules: [] });
    expect(cycleSummary(fresh)).toBe("4 semanas, deload na 4ª");
  });

  it("fila e opcionais sem repetição; tirar do programa limpa as regras", () => {
    const form = formFromProgram(program, "x");
    expect(makeOptional(form, "a")).toMatchObject({ rotation: ["b", "c", "e", "f"], optional: ["d", "g", "a"] });
    expect(addToRotation(form, "d")).toMatchObject({ rotation: ["a", "b", "c", "e", "f", "d"], optional: ["g"] });
    expect(removeFromProgram(form, "a")).toMatchObject({ rotation: ["b", "c", "e", "f"], restRules: [] });
    expect(addRestRule(form, "a", "c", 24).restRules).toHaveLength(1);
    expect(addRestRule(form, "a", "a", 24).restRules).toHaveLength(1);
    expect(addRestRule(form, "b", "e", 24).restRules[1]).toEqual({ workoutIds: ["b", "e"], minHours: 24 });
  });

  it("ciclo: redimensiona, deload por semana e RIR alvo", () => {
    const weeks = resizeWeeks(formFromProgram(program, "x").weeks, 3);
    expect(weeks[2]).toEqual({ week: 3, rirMin: null, rirMax: null, volumeMultiplier: 1 });
    expect(resizeWeeks(weeks, 1)).toHaveLength(1);
    const noDeload = setDeload(weeks, 2, false);
    expect(cycleSummary({ cycleWeeks: 3, weeks: noDeload })).toBe("3 semanas, sem deload");
    expect(setWeekRir(weeks, 3, 1, 2)[2]).toMatchObject({ rirMin: 1, rirMax: 2 });
  });

  it("valida", () => {
    const form = formFromProgram(program, "x");
    expect(validateForm(form)).toBeNull();
    expect(validateForm({ ...form, rotation: [] })).toMatch(/fila/);
    expect(validateForm({ ...form, optional: ["a"] })).toMatch(/opcional/);
    expect(validateForm({ ...form, cycleWeeks: 3 })).toMatch(/semanas/);
    expect(validateForm({ ...form, weeks: setWeekRir(form.weeks, 1, 3, 1) })).toMatch(/menor/);
    expect(validateForm({ ...form, restRules: [{ workoutIds: ["a", "a"], minHours: 48 }] })).toMatch(/dois treinos/);
    expect(validateForm({ ...form, restRules: [{ workoutIds: ["a", "b"], minHours: 200 }] })).toMatch(/168/);
    expect(validateForm({ ...form, weeklySessionTarget: 0 })).toMatch(/Meta/);
  });

  it("payload leva tudo (o PUT substitui o programa) e compara formulários", () => {
    const form = formFromProgram(program, "x");
    expect(toUpsertPayload(form, program, true)).toEqual({
      name: "Plano",
      startDate: "2026-11-30",
      cycleWeeks: 2,
      weeks: form.weeks,
      rotation: ["a", "b", "c", "e", "f"],
      optional: ["d", "g"],
      restRules: [{ workoutIds: ["c", "a"], minHours: 48 }],
      weeklySessionTarget: 4,
      active: true,
    });
    expect(toUpsertPayload({ ...form, restRules: [] }, null, true)).not.toHaveProperty("name");
    expect(sameForm(form, formFromProgram(program, "x"))).toBe(true);
    expect(sameForm(form, makeOptional(form, "a"))).toBe(false);
  });
});
