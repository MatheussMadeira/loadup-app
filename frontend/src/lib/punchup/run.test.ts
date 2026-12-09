import { describe, expect, it } from "vitest";

import type { PunchupSessionContent, SessionBlock } from "@/types/punchup";

import { comboSpeech, comboText, parseCombo } from "./combo";
import { applyTemplateToRounds, checklistWorkSec, EDITOR_PRESETS, editorTemplateId, estimateXp, gymXp, itemSeconds, resolveBlocks } from "./plan";
import {
  completeLap,
  completionPayload,
  endEarly,
  finishBlock,
  newRun,
  pauseRun,
  resumeRun,
  skipNextBlock,
  startNextBlock,
  toggleItem,
} from "./run";

const warmup: SessionBlock = {
  kind: "warmup",
  title: "Aquecimento",
  items: [{ exerciseId: "ex-rope-easy", target: "2 min", durationSec: 120 }],
};
const rope: SessionBlock = { kind: "rope", title: "Corda", rounds: [{ title: "Corda", cues: "", templateId: "rope2" }] };
const circuit: SessionBlock = {
  kind: "circuit",
  title: "Circuito",
  laps: 3,
  restBetweenLapsSec: 60,
  items: [
    { exerciseId: "ex-pushup", target: "10", withDumbbell: { exerciseId: "ex-goblet-squat", target: "12" } },
    { exerciseId: "ex-plank", target: "30 s", durationSec: 30 },
  ],
};
const blocks = [warmup, rope, circuit];

const base = {
  userId: "u1",
  clientId: "client-123",
  slug: "beg-1",
  level: "beginner" as const,
  isTest: false,
  title: "Guarda e jab",
  short: false,
  equipment: ["rope" as const],
  date: "2026-12-09",
};

describe("resolveBlocks", () => {
  const session = { blocks, shortBlocks: [warmup, rope] } as Pick<PunchupSessionContent, "blocks" | "shortBlocks">;

  it("versão curta usa os blocos prontos do backend", () => {
    expect(resolveBlocks(session, { short: true }).map((b) => b.kind)).toEqual(["warmup", "rope"]);
  });

  it("halter troca o item; sem corda vira corda imaginária", () => {
    const out = resolveBlocks(session, { equipment: ["dumbbell"] });
    expect(out[2].items?.[0]).toEqual({ exerciseId: "ex-goblet-squat", target: "12" });
    expect(out[1].title).toBe("Corda (corda imaginária)");
    const withRope = resolveBlocks(session, { equipment: ["rope"] });
    expect(withRope[2].items?.[0]).toEqual({ exerciseId: "ex-pushup", target: "10" });
    expect(withRope[1].title).toBe("Corda");
  });
});

describe("itens e XP", () => {
  it("segundos por item como no backend", () => {
    expect(itemSeconds({ target: "8" })).toBe(16);
    expect(itemSeconds({ target: "6/lado" })).toBe(24);
    expect(itemSeconds({ target: "6–8" })).toBe(16);
    expect(itemSeconds({ target: "20 s", durationSec: 20 })).toBe(20);
    expect(checklistWorkSec(circuit, 2)).toBe((20 + 30) * 2);
    expect(checklistWorkSec(warmup, 1)).toBe(0);
  });

  it("XP estimado offline", () => {
    const rules = { sessionBase: { beginner: 80, intermediate: 100, advanced: 120 }, perWorkMinute: 2, shortFactor: 0.6, partialFactor: 0.5, testBonus: 100 };
    expect(estimateXp(rules, { level: "beginner", workSec: 600, completedAll: true, short: false })).toBe(100);
    expect(estimateXp(rules, { level: "beginner", workSec: 600, completedAll: true, short: true })).toBe(68);
    expect(estimateXp(rules, { level: "beginner", workSec: 59, completedAll: false, short: false })).toBe(40);
    expect(gymXp(90, true)).toBe(105);
    expect(gymXp(10, false)).toBe(30);
    expect(gymXp(200, true)).toBe(120);
  });
});

describe("editor de round", () => {
  it("aplica o modelo só aos rounds escolhidos", () => {
    const shadow: SessionBlock = {
      kind: "shadow",
      title: "Shadow",
      rounds: [0, 1, 2, 3].map((i) => ({ title: `R${i}`, cues: "", templateId: "base" })),
    };
    const out = applyTemplateToRounds([warmup, shadow], 1, 1, 2, "novo");
    expect(out[1].rounds?.map((r) => r.templateId)).toEqual(["base", "novo", "novo", "base"]);
    expect(out[0]).toBe(warmup);
  });

  it("id do modelo aceito pelo backend e presets dentro dos limites", () => {
    expect(editorTemplateId("int-3", 3, 5)).toBe("app-int-3-4-6");
    expect(editorTemplateId("x".repeat(60), 0, 0)).toMatch(/^[a-z0-9-]{2,40}$/);
    for (const p of EDITOR_PRESETS) {
      const total = p.segments.reduce((s, x) => s + x.durationSec, 0);
      expect(total).toBeLessThanOrEqual(600);
      expect(p.segments.length).toBeLessThanOrEqual(30);
      expect(p.segments.every((x) => x.durationSec >= 5)).toBe(true);
    }
  });
});

describe("combos", () => {
  it("blocos, voz e texto", () => {
    expect(parseCombo("1-2-3b")).toEqual([
      { kind: "punch", label: "1", body: false },
      { kind: "punch", label: "2", body: false },
      { kind: "punch", label: "3", body: true },
    ]);
    expect(parseCombo("slip-2")[0]).toEqual({ kind: "defense", label: "SLIP", body: false });
    expect(comboSpeech("1-2-3b")).toBe("um-dois-três corpo");
    expect(comboSpeech("slip-2")).toBe("esquiva, dois");
    expect(comboText("roll-3")).toBe("pêndulo, 3");
  });
});

describe("treino em andamento", () => {
  it("começa no aquecimento sem relógio; bloco de rounds tem relógio", () => {
    const run = newRun(base, blocks, 1000);
    expect(run).toMatchObject({ blockIndex: 0, stage: "block", clock: null, lap: 1 });
    const t = finishBlock(run, blocks, { workSec: 0, shadowRounds: 0 }, 5000);
    expect(t.stage).toBe("transition");
    expect(t.transitionEndsAt).toBe(5000 + 45_000);
    const r = startNextBlock(t, blocks, 6000);
    expect(r).toMatchObject({ blockIndex: 1, stage: "block", clock: { startedAt: 6000, pausedAt: null } });
  });

  it("pular o próximo bloco conta sem trabalho", () => {
    const t = finishBlock(newRun(base, blocks, 0), blocks, { workSec: 0, shadowRounds: 0 }, 10);
    const skipped = skipNextBlock(t, blocks, 20);
    expect(skipped).toMatchObject({ blockIndex: 1, stage: "transition", workSecDone: 0 });
    const last = skipNextBlock(skipped, blocks, 30);
    expect(last).toMatchObject({ blockIndex: 2, stage: "finish", completedAt: 30 });
  });

  it("circuito: voltas com descanso e o fim do bloco", () => {
    let run = { ...newRun(base, blocks, 0), blockIndex: 2 };
    run = toggleItem(toggleItem(run, 0), 1);
    expect(run.checked).toEqual([0, 1]);
    run = toggleItem(run, 0);
    expect(run.checked).toEqual([1]);
    const lap = completeLap(run, circuit, 1000);
    expect(lap.blockDone).toBe(false);
    expect(lap.run).toMatchObject({ lap: 2, checked: [], lapRestEndsAt: 61_000 });
    expect(completeLap({ ...lap.run, lap: 3 }, circuit, 2000).blockDone).toBe(true);
  });

  it("pausa e volta só mexem no relógio do bloco de rounds", () => {
    const run = startNextBlock(finishBlock(newRun(base, blocks, 0), blocks, { workSec: 0, shadowRounds: 0 }, 0), blocks, 0);
    const paused = pauseRun(run, 10_000);
    expect(paused.clock?.pausedAt).toBe(10_000);
    expect(resumeRun(paused, 25_000).clock?.pausedMs).toBe(15_000);
  });

  it("dor que parou o treino: payload sem 'completei tudo', com a dor e o trabalho feito", () => {
    let run = newRun(base, blocks, Date.parse("2026-12-09T10:00:00Z"));
    run = { ...run, workSecDone: 300, pain: { outcome: "stopped", at: "2026-12-09T10:20:00.000Z" } };
    run = endEarly(run, { workSec: 45, shadowRounds: 1 }, Date.parse("2026-12-09T10:21:00Z"));
    const payload = completionPayload(run, { completedAll: true, breath: 6, technique: 7, effort: 8, note: "  joelho " });
    expect(payload).toMatchObject({
      slug: "beg-1",
      workSec: 345,
      durationSec: 21 * 60,
      shadowRoundsDone: 1,
      completedAll: false,
      note: "joelho",
      pain: { outcome: "stopped" },
      date: "2026-12-09",
    });
  });
});
