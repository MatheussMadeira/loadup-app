import { describe, expect, it } from "vitest";

import { countsForWeeklyVolume, isWorkSet, normalizeSeriesType, seriesUpper } from "./seriesTypes";

describe("tipos de série", () => {
  it("usa os nomes novos e converte os antigos guardados no aparelho", () => {
    expect(normalizeSeriesType("drop")).toBe("drop");
    expect(normalizeSeriesType("working")).toBe("work");
    expect(normalizeSeriesType("warm-up")).toBe("warmup");
    expect(normalizeSeriesType(undefined)).toBe("work");
    expect(seriesUpper("failure")).toBe("ATÉ A FALHA");
  });

  it("trabalho e falha contam como trabalho; drop só no volume semanal", () => {
    expect([isWorkSet("work"), isWorkSet("failure"), isWorkSet("working"), isWorkSet("drop"), isWorkSet("warmup")]).toEqual([true, true, true, false, false]);
    expect(countsForWeeklyVolume("drop")).toBe(true);
    expect(countsForWeeklyVolume("adaptation")).toBe(false);
  });
});
