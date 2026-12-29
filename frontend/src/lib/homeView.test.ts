import { describe, expect, it } from "vitest";

import type { Exercise } from "@/types";
import type { HistorySession, QueueItem } from "@/types/insights";

import {
  compactSeries,
  cycleSegments,
  dateLabel,
  deloadLine,
  estimateMinutes,
  lastSessionView,
  queueStatusLine,
  relativeDay,
  rirLabel,
  workoutLetter,
} from "./homeView";

const ex = (series: Exercise["series"], extra: Partial<Exercise> = {}): Exercise => ({
  _id: "e",
  name: "X",
  muscleGroup: "Peito",
  series,
  ...extra,
});

describe("Início e Fila", () => {
  it("data por extenso", () => {
    expect(dateLabel(new Date(2026, 11, 8, 12))).toBe("Terça, 8 de dezembro");
  });

  it("letra do treino como no backend", () => {
    expect(workoutLetter({ name: "Treino B" })).toBe("B");
    expect(workoutLetter({ name: "Potência", label: "B" })).toBe("B");
    expect(workoutLetter({ name: "Ombros e braços" })).toBe("O");
  });

  it("séries compactas", () => {
    expect(compactSeries(ex([{ type: "warmup", repsMin: 10, repsMax: 10 }, { type: "work", repsMin: 5, repsMax: 6 }, { type: "work", repsMin: 5, repsMax: 6 }]))).toBe("2×5–6");
    expect(compactSeries(ex([{ type: "work", repsMin: 5, repsMax: 5, perSide: true }]))).toBe("1×5/lado");
    expect(compactSeries(ex([{ type: "work", repsMin: undefined as unknown as number, repsMax: undefined as unknown as number, durationSec: 45 }]))).toBe("1×45 s");
    expect(compactSeries(ex([], { groupId: "g", rounds: 3 }))).toBe("3 voltas");
  });

  it("duração estimada", () => {
    expect(estimateMinutes([ex(Array.from({ length: 20 }, () => ({ type: "work" as const, repsMin: 8, repsMax: 8, restTime: 120 })))])).toBe(55);
  });

  it("faixa e textos do ciclo", () => {
    expect(cycleSegments({ week: 2, cycleWeeks: 4, deloadWeek: 4 })).toEqual([
      { state: "done", deload: false },
      { state: "current", deload: false },
      { state: "future", deload: false },
      { state: "future", deload: true },
    ]);
    expect(rirLabel({ rirMin: 2, rirMax: 2 })).toBe("RIR 2");
    expect(rirLabel({ rirMin: 1, rirMax: 2 })).toBe("RIR 1–2");
    expect(rirLabel({ rirMin: null, rirMax: null })).toBeNull();
    expect(deloadLine({ deload: false, daysUntilDeload: 12, incrementMain: false })).toBe(
      "Deload em 12 dias · próximo ciclo começa com mais carga",
    );
    expect(deloadLine({ deload: true, daysUntilDeload: 0, incrementMain: false })).toMatch(/deload/i);
    // Semana pelos treinos: progresso da volta da fila e deload em treinos.
    expect(
      deloadLine({ deload: false, daysUntilDeload: null, sessionsUntilDeload: 8, weekSessionsDone: 1, weekSessions: 3, incrementMain: false }),
    ).toBe("1 de 3 treinos da semana · deload em 8 treinos · próximo ciclo começa com mais carga");
    expect(deloadLine({ deload: false, daysUntilDeload: null, sessionsUntilDeload: 1, weekSessionsDone: 2, weekSessions: 3, incrementMain: false })).toMatch(
      /deload no próximo treino/,
    );
    expect(deloadLine({ deload: true, daysUntilDeload: null, sessionsUntilDeload: 0, weekSessionsDone: 0, weekSessions: 3, incrementMain: false })).toBe(
      "0 de 3 treinos da semana · semana de deload: mesma carga, menos séries",
    );
  });

  it("dias relativos", () => {
    expect(relativeDay("2026-12-07", "2026-12-08")).toBe("ontem");
    expect(relativeDay("2026-12-08", "2026-12-08")).toBe("hoje");
    expect(relativeDay("2026-12-05", "2026-12-08")).toBe("há 3 dias");
    expect(relativeDay("2026-11-20", "2026-12-08")).toBe("20/11");
  });

  it("última sessão com notas de boxe e sono", () => {
    const s = {
      day: "2026-12-07",
      workoutName: "Treino A",
      exercises: new Array(7).fill({ name: "x" }),
      totalSets: 24,
      ratings: { boxing: 8, sleep: 7 },
    } as unknown as HistorySession;
    expect(lastSessionView(s, "2026-12-08")).toEqual({
      title: "Treino A · ontem",
      summary: "7 exercícios · 24 séries",
      notes: ["Boxe 8", "Sono 7"],
    });
  });

  it("linha de estado na fila", () => {
    const base = { workoutId: "1", name: "A", label: "A", optional: false, doneThisWeek: false, blockedUntil: null } as const;
    expect(queueStatusLine({ ...base, state: "done", lastDoneAt: "2026-12-07T15:00:00Z", reason: null } as QueueItem, 7, "2026-12-08")).toBe(
      "Feito ontem · 7 exercícios",
    );
    expect(queueStatusLine({ ...base, state: "blocked", lastDoneAt: null, reason: "Liberado quinta · 48 h depois do A" } as QueueItem, 5, "2026-12-08")).toBe(
      "Liberado quinta · 48 h depois do A",
    );
    expect(queueStatusLine({ ...base, state: "optional", lastDoneAt: null, reason: null } as QueueItem, 4, "2026-12-08")).toBe(
      "Opcional · 4 exercícios · se sobrar energia",
    );
  });
});

import { inProgressLine } from "./homeView";

describe("treino em andamento", () => {
  it("aponta a próxima série pendente", () => {
    const exercises = [
      { name: "A", series: [{}, {}] },
      { name: "B", series: [{}, {}, {}, {}] },
    ] as unknown as Exercise[];
    const records = [
      { exerciseName: "A", seriesOrder: 1 },
      { exerciseName: "A", seriesOrder: 2 },
      { exerciseName: "B", seriesOrder: 1 },
      { exerciseName: "B", seriesOrder: 2 },
    ];
    expect(inProgressLine(exercises, records)).toBe("série 3 de 4 no exercício 2");
    expect(inProgressLine(exercises, [])).toBeNull();
  });
});

import { restRuleLines } from "./homeView";

describe("regras de descanso", () => {
  it("em texto, com o rótulo de cada treino", () => {
    const names = new Map([
      ["a", "A"],
      ["c", "C"],
    ]);
    expect(restRuleLines([{ workoutIds: ["a", "c"], minHours: 48 }], names)).toEqual(["A e C: pelo menos 48 h entre um e outro"]);
    expect(restRuleLines([{ workoutIds: ["a"], minHours: 48 }], names)).toEqual([]);
  });
});

describe("Início: sino e sequência (restaurados)", () => {
  it("número no sino até 9+", async () => {
    const { unreadBadge, streakLine } = await import("./homeView");
    expect(unreadBadge(0)).toBe("");
    expect(unreadBadge(3)).toBe("3");
    expect(unreadBadge(12)).toBe("9+");
    expect(streakLine(0)).toBeNull();
    expect(streakLine(1)).toBe("1 semana seguida treinando");
    expect(streakLine(4)).toBe("4 semanas seguidas treinando");
  });
});
