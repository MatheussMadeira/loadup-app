import { beforeEach, describe, expect, it } from "vitest";

import {
  ENDED_NOTICE_MAX_AGE_MS,
  formatEndedAgo,
  REST_TIMER_STORAGE_KEY,
  restoreRestTimer,
  saveRestTimer,
} from "./restTimerStorage";

/** I9: o descanso sobrevive ao iOS descartar o PWA. */
describe("restTimerStorage", () => {
  const NOW = 1_800_000_000_000;
  const next = { name: "Agachamento", muscleGroup: "Pernas" };

  beforeEach(() => {
    localStorage.clear();
  });

  it("descanso ainda rodando volta inteiro, com o push já agendado", () => {
    saveRestTimer({ targetTime: NOW + 45_000, restDuration: 90, nextExercise: next, pushScheduledFor: NOW + 45_000 });

    expect(restoreRestTimer(NOW)).toEqual({
      kind: "running",
      timer: { targetTime: NOW + 45_000, restDuration: 90, nextExercise: next, pushScheduledFor: NOW + 45_000 },
    });
    // continua salvo: um segundo descarte também se recupera
    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).not.toBeNull();
  });

  it("descanso que acabou com o app fechado: avisa uma vez só e limpa", () => {
    saveRestTimer({ targetTime: NOW - 42_000, restDuration: 90, nextExercise: null, pushScheduledFor: null });

    expect(restoreRestTimer(NOW)).toEqual({ kind: "ended", endedAgoSeconds: 42 });
    expect(restoreRestTimer(NOW)).toBeNull();
  });

  it("acabou há muito tempo: nem avisa", () => {
    saveRestTimer({
      targetTime: NOW - ENDED_NOTICE_MAX_AGE_MS - 1,
      restDuration: 90,
      nextExercise: null,
      pushScheduledFor: null,
    });
    expect(restoreRestTimer(NOW)).toBeNull();
    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).toBeNull();
  });

  it.each([
    ["JSON quebrado", "{nao-e-json"],
    ["sem targetTime", JSON.stringify({ restDuration: 90 })],
    ["duração zero", JSON.stringify({ targetTime: NOW + 1000, restDuration: 0 })],
    ["fim longe demais no futuro", JSON.stringify({ targetTime: NOW + 5 * 3600_000, restDuration: 90 })],
  ])("%s: ignora e limpa", (_label, raw) => {
    localStorage.setItem(REST_TIMER_STORAGE_KEY, raw);
    expect(restoreRestTimer(NOW)).toBeNull();
    expect(localStorage.getItem(REST_TIMER_STORAGE_KEY)).toBeNull();
  });

  it("formata o tempo desde o fim", () => {
    expect(formatEndedAgo(5)).toBe("5 s");
    expect(formatEndedAgo(120)).toBe("2 min");
    expect(formatEndedAgo(125)).toBe("2 min 5 s");
  });
});
