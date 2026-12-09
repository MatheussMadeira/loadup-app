import { describe, expect, it } from "vitest";

import type { TrainingSession } from "@/types/trainingSession";

import { formatElapsed, hidesFloatingWorkout, startDecision, workoutElapsedSeconds, workoutInProgress } from "./workoutInProgress";

const session = (o: Partial<TrainingSession>): TrainingSession => ({
  _id: "s1",
  userId: "u",
  date: "2026-12-08T00:00:00.000Z",
  dayOfWeek: "tuesday",
  status: "partial",
  records: [],
  createdAt: "2026-12-08T10:00:00.000Z",
  updatedAt: "2026-12-08T10:00:00.000Z",
  activeSeconds: 0,
  ...o,
});

describe("Treino em andamento", () => {
  it("começou e não terminou; só hoje", () => {
    expect(workoutInProgress(session({ status: "active" }), "2026-12-08")).toBe(true);
    expect(workoutInProgress(session({ records: [{} as never] }), "2026-12-08")).toBe(true);
    expect(workoutInProgress(session({ workoutId: "w-a" }), "2026-12-08")).toBe(true);
    expect(workoutInProgress(session({ _id: "local:abc" }), "2026-12-08")).toBe(true);
    expect(workoutInProgress(session({}), "2026-12-08")).toBe(false); // ficha aberta, nada feito
    expect(workoutInProgress(session({ status: "completed", workoutId: "w-a" }), "2026-12-08")).toBe(false);
    expect(workoutInProgress(session({ status: "skipped", records: [{} as never] }), "2026-12-08")).toBe(false);
    expect(workoutInProgress(session({ status: "active" }), "2026-12-09")).toBe(false);
    expect(workoutInProgress(null, "2026-12-08")).toBe(false);
  });

  it("tempo: soma o trecho atual só com o cronômetro rodando; local estima desde a criação", () => {
    const now = new Date("2026-12-08T10:10:00.000Z").getTime();
    expect(workoutElapsedSeconds(session({ status: "active", activeSeconds: 60, lastResumedAt: "2026-12-08T10:05:00.000Z" }), now)).toBe(360);
    expect(workoutElapsedSeconds(session({ status: "partial", activeSeconds: 60, lastResumedAt: "2026-12-08T10:05:00.000Z" }), now)).toBe(60);
    expect(workoutElapsedSeconds(session({ _id: "local:x" }), now)).toBe(600);
    expect(formatElapsed(65)).toBe("01:05");
    expect(formatElapsed(3729)).toBe("1:02:09");
  });

  it("não aparece no treino nem na conclusão", () => {
    expect(hidesFloatingWorkout("/train")).toBe(true);
    expect(hidesFloatingWorkout("/session/completed")).toBe(true);
    expect(hidesFloatingWorkout("/home")).toBe(false);
    expect(hidesFloatingWorkout("/queue")).toBe(false);
    expect(hidesFloatingWorkout("/session/2026-12-01")).toBe(false);
  });
});

describe("Começar com treino em andamento", () => {
  it("o mesmo continua, outro fica bloqueado, sem treino começa", () => {
    expect(startDecision(null, "w-a")).toBe("start");
    expect(startDecision({ workoutId: "w-a" }, "w-a")).toBe("continue");
    expect(startDecision({ workoutId: "w-a" }, "w-b")).toBe("blocked");
    expect(startDecision({ workoutId: null }, "w-b")).toBe("continue");
  });
});
