import { describe, expect, it } from "vitest";

import type { Series } from "@/types";

import { convertFichaSeries, fichaMeasureOf, fichaSeriesPayload, newFichaSeries } from "./fichaMeasure";

const reps = (min: number, max: number, extra: Partial<Series> = {}): Series => ({ type: "work", repsMin: min, repsMax: max, ...extra });

describe("tipo de medida na ficha", () => {
  it("usa o tipo gravado; sem ele, deduz tempo das séries ou cai em carga × reps", () => {
    expect(fichaMeasureOf({ measureType: "bodyweight_reps", series: [reps(8, 12)] })).toBe("bodyweight_reps");
    expect(fichaMeasureOf({ series: [{ type: "work", durationSec: 45 } as Series] })).toBe("time");
    expect(fichaMeasureOf({ series: [reps(8, 12)] })).toBe("load_reps");
    expect(fichaMeasureOf({ measureType: "distance", series: [reps(8, 12)] })).toBe("load_reps");
  });

  it("série nova segue o tipo", () => {
    expect(newFichaSeries("time")).toEqual({ type: "work", durationSec: 30 });
    expect(newFichaSeries("bodyweight_reps")).toEqual({ type: "work", repsMin: 8, repsMax: 12 });
  });

  it("para tempo, as reps máximas viram segundos; de volta, faixa padrão", () => {
    const timed = convertFichaSeries([reps(45, 45, { restTime: 60 })], "time");
    expect(timed).toEqual([{ type: "work", durationSec: 45, restTime: 60 }]);
    expect(convertFichaSeries(timed, "load_reps")).toEqual([{ type: "work", repsMin: 8, repsMax: 12, restTime: 60 }]);
  });

  it("carga × reps ↔ peso do corpo mantém as séries", () => {
    expect(convertFichaSeries([reps(12, 15)], "bodyweight_reps")).toEqual([reps(12, 15)]);
  });

  it("payload limpo e coerente com o tipo", () => {
    expect(fichaSeriesPayload([reps(10, 8, { suggestedWeight: 20 })], "load_reps")).toEqual([
      { type: "work", repsMin: 10, repsMax: 10 },
    ]);
    expect(fichaSeriesPayload([{ type: "work", durationSec: 45, restTime: 30 } as Series], "time")).toEqual([
      { type: "work", durationSec: 45, restTime: 30 },
    ]);
  });
});
