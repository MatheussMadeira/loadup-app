import { describe, expect, it } from "vitest";

import { filterPills, progressPills } from "./progressPills";

const session = (...exercises: Array<{ name: string; exerciseId?: string; types: string[] }>) => ({
  exercises: exercises.map((e) => ({ name: e.name, exerciseId: e.exerciseId, sets: e.types.map((type) => ({ type, weight: 50, reps: 8 })) })),
});

describe("Pílulas do Progresso", () => {
  it("todos com série de trabalho, principais primeiro, depois os mais feitos", () => {
    const pills = progressPills(
      [
        session({ name: "Supino", exerciseId: "e1", types: ["work"] }, { name: "Agachamento", exerciseId: "e2", types: ["work"] }, { name: "Mobilidade", types: ["warmup"] }),
        session({ name: "Supino", exerciseId: "e1", types: ["work"] }, { name: "Remada", exerciseId: "e3", types: ["failure"] }),
        session({ name: "Rosca", exerciseId: "e4", types: ["working"] }),
      ],
      [{ name: "Agachamento", exerciseId: "e2", isMain: true }, { name: "Supino", exerciseId: "e1" }],
    );
    expect(pills.map((p) => p.name)).toEqual(["Agachamento", "Supino", "Remada", "Rosca"]);
    expect(pills.find((p) => p.name === "Mobilidade")).toBeUndefined();
  });

  it("sem histórico: mostra os do plano", () => {
    expect(progressPills([], [{ name: "Terra", isMain: true }, { name: "Leg press" }]).map((p) => p.name)).toEqual(["Terra", "Leg press"]);
  });

  it("busca sem acento", () => {
    const pills = progressPills([session({ name: "Elevação pélvica", types: ["work"] }, { name: "Supino", types: ["work"] })], []);
    expect(filterPills(pills, "elevacao").map((p) => p.name)).toEqual(["Elevação pélvica"]);
    expect(filterPills(pills, "")).toHaveLength(2);
  });
});
