import { describe, expect, it } from "vitest";

import type { PunchupLibrary, PunchupLevel, RoundSegment, RoundSpec } from "@/types/punchup";

import { CallContext, callsForRound, comboPool, comboTags, drillPool, effectiveCadence, isPunchesOnly, seededRandom, segmentNote } from "./calls";
import { comboSpeech, comboText, parseCombo } from "./combo";
import { buildTimeline, viewAt } from "./engine";
import { templateMap } from "./plan";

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
      // Piso da fala na velocidade padrão (1,1): 0,8 s + 0,08 s por letra, em meios segundos.
      const spoken = Math.round((0.8 + ((0.065 * 1.35) / 1.1) * calls[k - 1].speech!.length) * 2) / 2;
      expect(gap).toBeGreaterThanOrEqual(Math.min(3, needed) - 1e-9);
      expect(gap).toBeLessThanOrEqual(Math.max(4, needed, spoken) + 1e-9);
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

  it("voz pelo nome do golpe, vírgula entre as ações", () => {
    const fixed: RoundSegment[] = [{ type: "combo", durationSec: 10, intensity: 2, combos: ["SL-2"] }];
    expect(callsForRound(round, fixed, 0, "shadow", ctx(), 0)[0][0]).toMatchObject({ combo: "sl-2", speech: "esquiva, direto" });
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

describe("conteúdo do treinador (P5)", () => {
  const coachLib: PunchupLibrary = {
    ...library,
    combos: [
      ...library.combos,
      { ...combo("c9", "intermediate", "feint-2"), source: "treinador" },
      { ...combo("c10", "beginner", "1-2b"), source: "treinador" },
      combo("c11", "beginner", "2"),
      combo("c12", "advanced", "1-2-3-4-5-6"),
    ],
    drills: [
      ...library.drills,
      { ...base, id: "fw-lat", level: "beginner", name: "Passo lateral", speech: "passo lateral", description: "x", cues: [], source: "treinador" },
      { ...base, id: "fw-old", level: "beginner", name: "Caixa", speech: "caixa", description: "x", cues: [] },
      { ...base, id: "fw-z", level: "advanced", name: "Z-step", speech: "passo em Z", description: "x", cues: [], source: "treinador" },
    ],
  };
  const c = (over: Partial<CallContext> = {}) => ctx({ library: coachLib, ...over });
  const noRound: RoundSpec = { title: "R", cues: "", templateId: "x" };

  it("item do treinador pesa +3 no combo; drills dele pesam 3 e valem do nível dele para cima", () => {
    const pool = comboPool(noRound, segments[0], c());
    expect(pool.find((p) => p.item === "feint-2")?.weight).toBe(4);
    expect(pool.find((p) => p.item === "1-2-3")?.weight).toBe(1);
    const drills = drillPool(c());
    expect(drills.map((d) => [d.key, d.weight])).toEqual([
      ["fw-a", 1],
      ["fw-b", 1],
      ["fw-lat", 3],
    ]);
    // Caixa (Iniciante, sem fonte) e Z-step (Avançado) ficam fora do Intermediário.
    expect(drillPool(c({ level: "advanced" })).map((d) => d.key)).toEqual(["fw-lat", "fw-z"]);
  });

  it("Potência de tronco: uma instrução grande por minuto, sem combos", () => {
    const trunk: RoundSegment[] = [
      { type: "instruction", durationSec: 60, intensity: 2, text: "Mãos para trás, gira o tronco", speech: "mãos para trás, gira o tronco" },
      { type: "lead", durationSec: 60, intensity: 2 },
      { type: "rear", durationSec: 60, intensity: 2 },
    ];
    const calls = callsForRound(noRound, trunk, 0, "shadow", c(), 0);
    expect(calls.map((s) => s.map((x) => [x.kind, x.title, x.speech]))).toEqual([
      [["instruction", "Mãos para trás, gira o tronco", "mãos para trás, gira o tronco"]],
      [["instruction", "Só a mão da frente", "só a mão da frente"]],
      [["instruction", "Só a mão de trás", "só a mão de trás"]],
    ]);
  });

  it("Sombra com peso: só golpes 1–6, até 2 por chamada (inclui os curtos dos níveis de baixo), 4–5 s e 'guarda alta' a cada 20 s", () => {
    const weighted: RoundSegment = {
      type: "combo",
      durationSec: 180,
      intensity: 2,
      maxActions: 2,
      punchesOnly: true,
      cadence: { minSec: 4, maxSec: 5 },
      reminder: { speech: "guarda alta", everySec: 20 },
      equipment: "dumbbell",
      text: "Halter leve",
      withoutText: "Sem halter",
    };
    const pool = comboPool(noRound, weighted, c());
    expect(pool.every((p) => p.item.split("-").length <= 2)).toBe(true);
    expect(pool.map((p) => p.item)).toEqual(expect.arrayContaining(["1-2", "1", "2", "1-2b"]));
    expect(pool.map((p) => p.item)).not.toContain("1-2-3-4-5-6");
    // Sem defesas, fintas nem passos.
    expect(pool.map((p) => p.item)).not.toContain("feint-2");
    expect(pool.every((p) => isPunchesOnly(p.item))).toBe(true);
    expect(isPunchesOnly("3b-6")).toBe(true);
    for (const x of ["slip-2", "feint-1", "back", "1-back", "7", "roll-3"]) expect(isPunchesOnly(x)).toBe(false);
    const [calls] = callsForRound(noRound, [weighted], 0, "shadow", c({ cadence: { minSec: 2, maxSec: 3 } }), 0);
    const combos = calls.filter((x) => x.kind === "combo");
    const reminders = calls.filter((x) => x.kind === "reminder");
    expect(reminders.length).toBeGreaterThanOrEqual(7);
    expect(reminders.every((r) => r.speech === "guarda alta")).toBe(true);
    for (let k = 1; k < reminders.length; k++) {
      const gap = reminders[k].atSec - reminders[k - 1].atSec;
      expect(gap).toBeGreaterThanOrEqual(15);
      expect(gap).toBeLessThanOrEqual(25);
    }
    // Cadência do segmento (4–5 s) vale sobre a do contexto (2–3 s), contando a folga do lembrete.
    for (let k = 1; k < calls.length; k++) {
      if (calls[k - 1].kind !== "combo") continue;
      const gap = calls[k].atSec - calls[k - 1].atSec;
      expect(gap).toBeGreaterThanOrEqual(4);
      expect(gap).toBeLessThanOrEqual(5);
    }
    expect(combos.length).toBeGreaterThan(25);
    expect(segmentNote(weighted, ["dumbbell"])?.text).toBe("Halter leve");
    expect(segmentNote(weighted, ["rope"])?.text).toBe("Sem halter");
    expect(segmentNote({ type: "lead", durationSec: 60, intensity: 2, text: "x" })).toBeNull();
  });

  it("lembrete fora dos combos não cai em cima de outra chamada; a tela não troca no lembrete", () => {
    const free: RoundSegment = { type: "footwork", durationSec: 70, intensity: 1, reminder: { speech: "guarda alta", everySec: 15 } };
    const [calls] = callsForRound(noRound, [free], 0, "shadow", c(), 0);
    const drillTimes = calls.filter((x) => x.kind === "drill").map((x) => x.atSec);
    for (const r of calls.filter((x) => x.kind === "reminder")) {
      for (const d of drillTimes) expect(Math.abs(r.atSec - d)).toBeGreaterThanOrEqual(2);
    }
    const templates = templateMap([{ id: "t", name: "t", segments: [free], restBetweenRoundsSec: 0 }]);
    const timeline = buildTimeline({ kind: "shadow", title: "S", rounds: [{ title: "R", cues: "", templateId: "t" }] }, templates, { calls: c() });
    const reminder = timeline.steps[1].calls.find((x) => x.kind === "reminder")!;
    expect(viewAt(timeline, reminder.atSec + 0.1).call?.kind).toBe("drill");
  });

  it("finta e passo atrás no chip, na voz e no texto acessível", () => {
    expect(comboSpeech("feint-2")).toBe("finta, direto");
    expect(comboSpeech("1-back-1-2")).toBe("jab, passo atrás, jab, direto");
    expect(parseCombo("feint-2")[0]).toEqual({ kind: "defense", label: "FINTA", body: false });
    expect(comboText("1-back-1-2")).toBe("jab, passo atrás, jab, direto");
  });
});


describe("tempo da fala com os nomes", () => {
  it("a chamada seguinte espera a fala do combo longo terminar", () => {
    const seg: RoundSegment[] = [{ type: "combo", durationSec: 60, intensity: 2, combos: ["1-2-3-4-5-6"] }];
    const calls = callsForRound({ title: "x", cues: "", templateId: "t" }, seg, 0, "shadow", ctx({ cadence: { minSec: 2, maxSec: 2 } }), 0)[0];
    const speech = calls[0].speech!;
    expect(speech).toBe("jab, direto, cruzado de esquerda, cruzado de direita, upper de esquerda, upper de direita");
    // 0,8 s + 0,065 s por letra ≈ 6,5 s (a cadência de 2 s não vale aqui).
    expect(calls[1].atSec - calls[0].atSec).toBeGreaterThanOrEqual(6);
  });

  it("voz mais lenta nas configurações: mais tempo entre as chamadas", () => {
    const seg: RoundSegment[] = [{ type: "combo", durationSec: 60, intensity: 2, combos: ["1-2-3-4"] }];
    const gap = (speechRate: number) => {
      const [calls] = callsForRound({ title: "x", cues: "", templateId: "t" }, seg, 0, "shadow", ctx({ cadence: { minSec: 2, maxSec: 2 }, speechRate }), 0);
      return calls[1].atSec - calls[0].atSec;
    };
    expect(gap(0.85)).toBeGreaterThan(gap(1.25));
  });

  it("canhoto: a voz do round troca o lado", () => {
    const seg: RoundSegment[] = [{ type: "combo", durationSec: 10, intensity: 2, combos: ["3"] }];
    const [calls] = callsForRound({ title: "x", cues: "", templateId: "t" }, seg, 0, "shadow", ctx({ stance: "southpaw" }), 0);
    expect(calls[0].speech).toBe("cruzado de direita");
  });
});
