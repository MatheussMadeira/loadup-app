import { describe, expect, it } from "vitest";

import {
  completedDateLabel,
  completedPageMode,
  durationMinutes,
  findNewRecord,
  ratingsToSend,
  rirSummary,
  workSetCount,
} from "./completedView";
import type { LoggedSet } from "@/types";
import type { ProgressPoint } from "@/types/insights";

const set = (over: Partial<LoggedSet>): LoggedSet => ({
  _id: Math.random().toString(36),
  exerciseName: "Supino",
  seriesType: "work",
  seriesOrder: 1,
  weight: 20,
  repsCompleted: 8,
  restTime: 90,
  ...over,
});

const point = (sessionId: string, bestSet: ProgressPoint["bestSet"]): ProgressPoint => ({
  sessionId,
  date: "2026-12-01",
  day: "2026-12-01",
  workoutName: "B",
  deload: false,
  cycle: 1,
  week: 1,
  cycleLabel: null,
  sets: 3,
  workSets: 3,
  bestSet,
  e1rm: null,
  volume: 0,
});

describe("completedDateLabel", () => {
  it("formata dia da semana e data curtos", () => {
    expect(completedDateLabel(new Date(2026, 11, 8))).toBe("TERÇA · 8 DEZ");
  });
});

describe("durationMinutes", () => {
  it("arredonda e nunca dá zero com tempo", () => {
    expect(durationMinutes(3120)).toBe(52);
    expect(durationMinutes(20)).toBe(1);
  });
  it("null sem tempo ativo", () => {
    expect(durationMinutes(0)).toBeNull();
    expect(durationMinutes(undefined)).toBeNull();
  });
});

describe("workSetCount", () => {
  it("conta trabalho e falha, não aquecimento nem drop", () => {
    const records = [
      set({ seriesType: "warmup" }),
      set({ seriesType: "work" }),
      set({ seriesType: "failure" }),
      set({ seriesType: "drop" }),
    ];
    expect(workSetCount(records)).toBe(2);
  });
});

describe("rirSummary", () => {
  const records = [set({ rirActual: 2 }), set({ rirActual: 2 }), set({ rirActual: 3 }), set({ seriesType: "warmup", rirActual: 8 })];

  it("no alvo dentro da faixa da semana", () => {
    expect(rirSummary(records, { rirMin: 2, rirMax: 3 })).toEqual({ value: 2, caption: "média, no alvo", tone: "brand" });
  });
  it("acima do alvo quando sobra RIR", () => {
    expect(rirSummary(records, { rirMin: 0, rirMax: 1 })?.caption).toBe("média, acima do alvo");
  });
  it("abaixo do alvo quando passa do limite", () => {
    expect(rirSummary([set({ rirActual: 0 })], { rirMin: 2, rirMax: 3 })?.caption).toBe("média, abaixo do alvo");
  });
  it("sem faixa: só a média", () => {
    expect(rirSummary(records, null)?.caption).toBe("média");
  });
  it("null sem RIR anotado", () => {
    expect(rirSummary([set({})], { rirMin: 2, rirMax: 2 })).toBeNull();
  });
});

describe("findNewRecord", () => {
  it("acha a série que supera as sessões anteriores", () => {
    const rec = findNewRecord("today", [
      { exerciseName: "Supino inclinado", sessions: [point("a", { weight: 26, reps: 8 }), point("today", { weight: 28, reps: 6 })] },
    ]);
    expect(rec).toEqual({ exerciseName: "Supino inclinado", weight: 28, reps: 6, label: "28 kg × 6" });
  });
  it("mesma carga com mais reps conta", () => {
    expect(
      findNewRecord("today", [{ exerciseName: "X", sessions: [point("a", { weight: 20, reps: 8 }), point("today", { weight: 20, reps: 9 })] }]),
    ).not.toBeNull();
  });
  it("primeira vez no exercício não é recorde", () => {
    expect(findNewRecord("today", [{ exerciseName: "X", sessions: [point("today", { weight: 40, reps: 5 })] }])).toBeNull();
  });
  it("igualar não é recorde", () => {
    expect(
      findNewRecord("today", [{ exerciseName: "X", sessions: [point("a", { weight: 20, reps: 8 }), point("today", { weight: 20, reps: 8 })] }]),
    ).toBeNull();
  });
  it("entre vários fica o de maior carga, com decimal BR", () => {
    const rec = findNewRecord("today", [
      { exerciseName: "Rosca", sessions: [point("a", { weight: 10, reps: 8 }), point("today", { weight: 12.5, reps: 8 })] },
      { exerciseName: "Agacho", sessions: [point("a", { weight: 60, reps: 5 }), point("today", { weight: 62.5, reps: 5 })] },
    ]);
    expect(rec?.exerciseName).toBe("Agacho");
    expect(rec?.label).toBe("62,5 kg × 5");
  });
});

describe("ratingsToSend", () => {
  it("só as notas mexidas", () => {
    expect(ratingsToSend({ effort: 8, sleep: null, boxing: 7, hadBoxing: false })).toEqual({ effort: 8 });
  });
  it("boxe só com o boxe marcado", () => {
    expect(ratingsToSend({ effort: null, sleep: 7, boxing: 5, hadBoxing: true })).toEqual({ sleep: 7, boxing: 5 });
  });
});

describe("completedPageMode", () => {
  it("logo após o treino: Finalizar com check-in (programa)", () => {
    expect(completedPageMode({ review: false, isProgram: true })).toEqual({ primaryLabel: "Finalizar treino", showCheckIn: true });
    expect(completedPageMode({ review: false, isProgram: false })).toEqual({ primaryLabel: "Finalizar treino", showCheckIn: false });
  });

  it("revendo um treino finalizado: só Fechar; notas só se ainda não foram dadas", () => {
    expect(completedPageMode({ review: true, isProgram: true, ratings: null })).toEqual({ primaryLabel: "Fechar", showCheckIn: true });
    expect(completedPageMode({ review: true, isProgram: true, ratings: { effort: 7 } })).toEqual({ primaryLabel: "Fechar", showCheckIn: false });
    expect(completedPageMode({ review: true, isProgram: false })).toEqual({ primaryLabel: "Fechar", showCheckIn: false });
  });
});
