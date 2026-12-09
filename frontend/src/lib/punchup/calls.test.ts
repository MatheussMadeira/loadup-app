import { describe, expect, it } from "vitest";

import type { PunchupLibrary, PunchupLevel, RoundSegment, RoundSpec } from "@/types/punchup";

import { CallContext, callsForRound, comboPool, comboTags, effectiveCadence, seededRandom } from "./calls";

const base = { videoUrl: "", videoSearch: "", active: true, custom: false };

function combo(id: string, level: PunchupLevel, c: string) {
  return { ...base, id, level, combo: c, tags: comboTags(c) };
}

const library: PunchupLibrary = {
  combos: [
    combo("c1", "intermediate", "1-2"),
    combo("c2", "intermediate", "1-2-3"),
    combo("c3", "intermediate", "1-6-3-2"),
    combo("c4", "intermediate", "2-3b-2"),
    combo("c5", "intermediate", "1-1-2"),
    combo("c6", "intermediate", "sl-2-3"),
    { ...combo("c7", "intermediate", "5-6-5-2"), active: false },
    combo("c8", "beginner", "1"),
  ],
  drills: [
    { ...base, id: "fw-a", level: "intermediate", name: "Ângulo de saída", speech: "ângulo", description: "Pivô e sai.", cues: [] },
    { ...base, id: "fw-b", level: "intermediate", name: "Pêndulo", speech: "pêndulo", description: "Vai e volta.", cues: [] },
  ],
  defenses: [
    { ...base, id: "dc-1", level: "intermediate", name: "Esquiva e 2", against: "1", counter: "sl-2", description: "", tags: ["defesa", "direto"] },
    { ...base, id: "dc-2", level: "intermediate", name: "Abaixa e 3", against: "2", counter: "d-3b", description: "", tags: ["defesa", "corpo"] },
  ],
  themes: [{ id: "th-body", level: "intermediate", name: "Corpo", focus: "Golpes na linha de cintura", tags: ["corpo"] }],
};

const segments: RoundSegment[] = [
  { type: "combo", durationSec: 40, intensity: 2 },
  { type: "footwork", durationSec: 30, intensity: 1 },
  { type: "defense", durationSec: 40, intensity: 2 },
  { type: "free", durationSec: 30, intensity: 1 },
  { type: "burst", durationSec: 20, intensity: 3 },
];

const round: RoundSpec = { title: "Round", cues: "", templateId: "x", combos: ["1-2"] };
const ctx = (over: Partial<CallContext> = {}): CallContext => ({
  library,
  level: "intermediate",
  cadence: { minSec: 3, maxSec: 4 },
  seed: "s1",
  ...over,
});

describe("chamadas do round", () => {
  it("mesma semente, mesmas chamadas; semente diferente muda o sorteio", () => {
    const a = callsForRound(round, segments, 0, "shadow", ctx(), 0);
    const b = callsForRound(round, segments, 0, "shadow", ctx(), 0);
    expect(a).toEqual(b);
    const c = callsForRound(round, segments, 0, "shadow", ctx({ seed: "s2" }), 0);
    expect(c[0].map((x) => x.combo)).not.toEqual(a[0].map((x) => x.combo));
  });

  it("nunca o mesmo combo duas vezes seguidas, nem na passagem combo → defesa", () => {
    for (let i = 0; i < 20; i++) {
      const calls = callsForRound(round, segments, 0, "shadow", ctx({ seed: `n${i}` }), i)
        .flat()
        .filter((c) => c.kind === "combo" || c.kind === "defense");
      for (let k = 1; k < calls.length; k++) expect(calls[k].combo).not.toBe(calls[k - 1].combo);
    }
  });

  it("intervalo dentro da cadência ou o tempo mínimo do combo, sem chamada no fim do segmento", () => {
    const calls = callsForRound(round, segments, 0, "shadow", ctx(), 0)[0];
    expect(calls[0].atSec).toBe(0.6);
    for (let k = 1; k < calls.length; k++) {
      const gap = calls[k].atSec - calls[k - 1].atSec;
      const needed = 0.8 + 0.6 * calls[k - 1].combo!.split("-").length;
      expect(gap).toBeGreaterThanOrEqual(Math.min(3, needed) - 1e-9);
      expect(gap).toBeLessThanOrEqual(Math.max(4, needed) + 1e-9);
    }
    expect(calls[calls.length - 1].atSec).toBeLessThanOrEqual(40 - 1.5);
  });

  it("cadência mais rápida, mais chamadas", () => {
    const slow = callsForRound(round, segments, 0, "shadow", ctx({ cadence: { minSec: 4, maxSec: 5 } }), 0)[0];
    const fast = callsForRound(round, segments, 0, "shadow", ctx({ cadence: { minSec: 2, maxSec: 3 } }), 0)[0];
    expect(fast.length).toBeGreaterThan(slow.length);
  });

  it("cada segmento tem o seu estímulo: drill, defesa, livre e explosão", () => {
    const [comboCalls, drill, defense, free, burst] = callsForRound(round, segments, 100, "shadow", ctx(), 0);
    expect(comboCalls.every((c) => c.kind === "combo" && c.atSec >= 100 && c.atSec < 140)).toBe(true);
    expect(drill).toHaveLength(2);
    expect(drill[0].atSec).toBeCloseTo(140.6);
    expect(drill[1].atSec).toBeCloseTo(155.6);
    expect(drill[0]).toMatchObject({ kind: "drill" });
    expect(["Ângulo de saída", "Pêndulo"]).toContain(drill[0].title);
    expect(defense.every((c) => c.kind === "defense" && /^(sl|sr|d|roll|block)-/.test(c.combo!))).toBe(true);
    expect(free).toHaveLength(1);
    expect(free[0]).toMatchObject({ kind: "free", title: "Shadow livre", speech: "livre" });
    expect(free[0].atSec).toBeCloseTo(210.6);
    expect(burst[0]).toMatchObject({ kind: "burst", speech: "explosão" });
  });

  it("dois blocos de footwork no round usam drills diferentes", () => {
    const two: RoundSegment[] = [
      { type: "footwork", durationSec: 30, intensity: 1 },
      { type: "footwork", durationSec: 30, intensity: 1 },
    ];
    const [a, b] = callsForRound(round, two, 0, "shadow", ctx(), 0);
    expect(a[0].title).not.toBe(b[0].title);
  });

  it("só combos ativos do nível; o tema pesa mais", () => {
    const themed: RoundSpec = { ...round, combos: [], themeId: "th-body" };
    const pool = comboPool(themed, segments[0], ctx());
    expect(pool.map((p) => p.item)).not.toContain("5-6-5-2");
    expect(pool.map((p) => p.item)).not.toContain("1");
    expect(pool.find((p) => p.item === "2-3b-2")?.weight).toBe(3);
    expect(pool.find((p) => p.item === "1-2")?.weight).toBe(1);
    // Os combos do round pesam 4.
    expect(comboPool(round, segments[0], ctx()).find((p) => p.item === "1-2")?.weight).toBe(4);
  });

  it("voz curta: hífen entre golpes, vírgula depois da defesa", () => {
    const fixed: RoundSegment[] = [{ type: "combo", durationSec: 10, intensity: 2, combos: ["SL-2"] }];
    expect(callsForRound(round, fixed, 0, "shadow", ctx(), 0)[0][0]).toMatchObject({ combo: "sl-2", speech: "esquiva, dois" });
  });

  it("sem biblioteca (cache antigo): os combos do round", () => {
    const calls = callsForRound(round, segments, 0, "shadow", ctx({ library: undefined }), 0);
    expect(calls[0].every((c) => c.combo === "1-2")).toBe(true);
    expect(calls[1][0]).toMatchObject({ kind: "drill", title: "Footwork" });
    expect(calls[2].every((c) => c.combo === "1-2")).toBe(true);
  });

  it("corda: só as trocas de ritmo", () => {
    const rope: RoundSegment[] = [
      { type: "free", durationSec: 40, intensity: 1 },
      { type: "burst", durationSec: 20, intensity: 3 },
      { type: "free", durationSec: 40, intensity: 1 },
    ];
    const calls = callsForRound(round, rope, 0, "rope", ctx(), 0);
    expect(calls.map((s) => s.map((c) => c.speech))).toEqual([[], ["rápido"], ["volta ao ritmo"]]);
  });
});

describe("cadência e sorteio", () => {
  it("a do usuário vale sobre a do nível; sem nada, o padrão", () => {
    expect(effectiveCadence("beginner", undefined)).toEqual({ minSec: 4, maxSec: 5 });
    expect(effectiveCadence("advanced", undefined)).toEqual({ minSec: 2, maxSec: 3 });
    const byLevel = { beginner: { minSec: 5, maxSec: 6 }, intermediate: { minSec: 3, maxSec: 4 }, advanced: { minSec: 2, maxSec: 3 } };
    expect(effectiveCadence("beginner", byLevel)).toEqual({ minSec: 5, maxSec: 6 });
    expect(effectiveCadence("beginner", byLevel, { cadenceMinSec: 2, cadenceMaxSec: 3 })).toEqual({ minSec: 2, maxSec: 3 });
    expect(effectiveCadence("beginner", byLevel, { cadenceMinSec: null, cadenceMaxSec: null })).toEqual({ minSec: 5, maxSec: 6 });
  });

  it("gerador com semente é estável e fica em [0, 1)", () => {
    const a = seededRandom("x");
    const b = seededRandom("x");
    for (let i = 0; i < 100; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it("etiquetas do combo", () => {
    expect(comboTags("1-2-3b-2")).toEqual(expect.arrayContaining(["jab", "direto", "cruzado", "corpo", "volume"]));
    expect(comboTags("sl-2")).toEqual(expect.arrayContaining(["defesa", "direto"]));
  });
});
