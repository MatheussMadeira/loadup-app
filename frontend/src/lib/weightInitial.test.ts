import { describe, expect, it } from "vitest";

import { initialWeightValue, minWeightFor, weightReady, weightRequired } from "./execution";

describe("carga inicial da série", () => {
  it("ficha semanal (sem tipo): sem carga anterior nem sugestão começa vazio e não deixa concluir", () => {
    expect(initialWeightValue(null, undefined)).toBe("");
    expect(weightReady("", undefined)).toBe(false);
    expect(weightReady("0", undefined)).toBe(false);
    expect(weightReady("20", undefined)).toBe(true);
  });

  it("modo programa, load_reps: começa vazio e exige carga preenchida", () => {
    expect(weightRequired("load_reps")).toBe(true);
    expect(initialWeightValue(undefined, "load_reps")).toBe("");
    expect(weightReady("", "load_reps")).toBe(false);
    expect(weightReady("0", "load_reps")).toBe(false);
    expect(weightReady("12,5", "load_reps")).toBe(true);
    expect(minWeightFor("load_reps")).toBe(0.5);
  });

  it("com carga anterior ou sugestão, usa o valor e deixa concluir", () => {
    expect(initialWeightValue(42.5, "load_reps")).toBe("42.5");
    expect(initialWeightValue(30, undefined)).toBe("30");
    expect(weightReady(initialWeightValue(30, undefined), undefined)).toBe(true);
  });

  it("bodyweight_reps: começa em 0 (carga extra) e aceita 0", () => {
    expect(initialWeightValue(null, "bodyweight_reps")).toBe("0");
    expect(weightReady("0", "bodyweight_reps")).toBe(true);
    expect(weightReady("", "bodyweight_reps")).toBe(true);
    expect(weightReady("10", "bodyweight_reps")).toBe(true);
    expect(minWeightFor("bodyweight_reps")).toBe(0);
  });

  it("tempo e distância: carga opcional, começa em 0", () => {
    expect(initialWeightValue(null, "load_reps", "time")).toBe("0");
    expect(weightReady("", "time", "time")).toBe(true);
    expect(weightReady("0", undefined, "distance")).toBe(true);
  });

  it("recusa carga acima de 500 kg ou inválida", () => {
    expect(weightReady("501", "load_reps")).toBe(false);
    expect(weightReady("abc", "load_reps")).toBe(false);
  });
});
