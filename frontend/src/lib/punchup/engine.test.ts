import { describe, expect, it } from "vitest";

import type { RoundTemplate, SessionBlock } from "@/types/punchup";

import {
  buildTimeline,
  elapsedSec,
  eventsBetween,
  eventsToPlay,
  pauseClock,
  resumeClock,
  roundsDoneAt,
  skipStep,
  startClock,
  stepEndAt,
  viewAt,
  workSecAt,
} from "./engine";
import { templateMap } from "./plan";

const templates = templateMap([
  {
    id: "r2-combo",
    name: "2:00 com combos",
    segments: [
      { type: "free", durationSec: 30, intensity: 1 },
      { type: "combo", durationSec: 90, intensity: 2 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: "r2-finish",
    name: "2:00 com 20 s finais",
    segments: [
      { type: "combo", durationSec: 100, intensity: 2 },
      { type: "burst", durationSec: 20, intensity: 3 },
    ],
    restBetweenRoundsSec: 60,
  },
  {
    id: "tabata",
    name: "Tabata",
    segments: [
      { type: "burst", durationSec: 20, intensity: 3 },
      { type: "rest", durationSec: 10, intensity: 1 },
    ],
    restBetweenRoundsSec: 0,
  },
] satisfies RoundTemplate[]);

const block: SessionBlock = {
  kind: "shadow",
  title: "Shadow",
  rounds: [
    { title: "Jab", cues: "Jab e volta", templateId: "r2-combo", combos: ["1", "1-1"] },
    { title: "Final", cues: "Acelera no fim", templateId: "r2-finish", combos: ["1-2"] },
  ],
};

// Preparar 0–5 · round 1 5–125 (livre 5–35, combo 35–125) · descanso 125–185 · round 2 185–305 (combo 185–285, explosão 285–305).
const timeline = buildTimeline(block, templates);

describe("buildTimeline", () => {
  it("monta preparar, segmentos e descansos com o fim de cada passo", () => {
    expect(timeline.steps.map((s) => [s.kind, s.startSec, s.endSec])).toEqual([
      ["prepare", 0, 5],
      ["segment", 5, 35],
      ["segment", 35, 125],
      ["rest", 125, 185],
      ["segment", 185, 285],
      ["segment", 285, 305],
    ]);
    expect(timeline.totalSec).toBe(305);
    expect(timeline.rounds).toHaveLength(2);
  });

  it("não põe descanso depois do último round nem quando o modelo não tem", () => {
    const tabata = buildTimeline(
      { kind: "shadow", title: "T", rounds: [{ title: "a", cues: "", templateId: "tabata" }, { title: "b", cues: "", templateId: "tabata" }] },
      templates,
    );
    expect(tabata.steps.filter((s) => s.kind === "rest")).toHaveLength(0);
    expect(tabata.totalSec).toBe(5 + 60);
  });
});

describe("viewAt", () => {
  it("preparar: contagem de 5 s", () => {
    const v = viewAt(timeline, 1.2, 7);
    expect(v).toMatchObject({ phase: "prepare", clockSec: 4 });
  });

  it("trabalho: relógio do round e combo da vez com a voz a cada N s", () => {
    const v = viewAt(timeline, 40, 7);
    expect(v.phase).toBe("work");
    expect(v.clockSec).toBe(85);
    expect(v.combo).toBe("1");
    expect(v.nextComboInSec).toBe(2);
    expect(viewAt(timeline, 43, 7).combo).toBe("1-1");
    expect(viewAt(timeline, 50, 7).combo).toBe("1");
  });

  it("últimos 10 s do round e explosão", () => {
    expect(viewAt(timeline, 116, 7).last10).toBe(true);
    expect(viewAt(timeline, 114, 7).last10).toBe(false);
    const burst = viewAt(timeline, 290, 7);
    expect(burst.phase).toBe("burst");
    expect(burst.combo).toBeNull();
  });

  it("descanso mostra o próximo round", () => {
    const v = viewAt(timeline, 130, 7);
    expect(v.phase).toBe("rest");
    expect(v.clockSec).toBe(55);
    expect(v.step?.roundTitle).toBe("Final");
    expect(v.step?.roundIndex).toBe(1);
  });

  it("fim do bloco", () => {
    expect(viewAt(timeline, 305, 7).done).toBe(true);
  });
});

describe("eventsBetween", () => {
  const types = (from: number, to: number) => eventsBetween(timeline, from, to, 7).map((e) => e.type);

  it("sino no início do round e bipes do preparar", () => {
    expect(types(0, 5)).toEqual(["beep", "beep", "beep", "bell"]);
  });

  it("troca de segmento: bipe duplo e o primeiro combo", () => {
    expect(types(34.9, 35.1)).toEqual(["segment", "combo"]);
  });

  it("10 s finais e os 3 sinos do fim do round", () => {
    expect(types(114, 116)).toEqual(["last10"]);
    expect(types(124.5, 125.5)).toEqual(["bell3"]);
  });

  it("bipes 3-2-1 no fim do descanso", () => {
    expect(eventsBetween(timeline, 181.5, 184.5, 7).map((e) => e.n)).toEqual([3, 2, 1]);
  });

  it("fim do bloco", () => {
    expect(types(304, 306)).toEqual(["bell3", "blockDone"]);
  });

  it("intervalo vazio ou invertido não toca nada", () => {
    expect(types(40, 40)).toEqual([]);
    expect(types(50, 40)).toEqual([]);
  });
});

describe("volta ao app (atraso)", () => {
  it("passada normal toca tudo", () => {
    const events = eventsBetween(timeline, 34.9, 35.1, 7);
    expect(eventsToPlay(events, 0.2)).toHaveLength(2);
  });

  it("depois de um salto, só o último aviso (sem combo atrasado)", () => {
    // Tela apagada do meio do round 1 até o descanso: perdeu combos, 10 s finais e o fim do round.
    const events = eventsBetween(timeline, 60, 130, 7);
    expect(events.length).toBeGreaterThan(3);
    expect(eventsToPlay(events, 70).map((e) => e.type)).toEqual(["bell3"]);
  });

  it("salto até depois do fim do bloco: último sino e fim do bloco", () => {
    const events = eventsBetween(timeline, 200, 400, 7);
    expect(eventsToPlay(events, 200).map((e) => e.type)).toEqual(["bell3", "blockDone"]);
  });

  it("o relógio recupera o atraso pela hora de início (endAt)", () => {
    const clock = startClock(1_000_000);
    // 200 s sem quadro nenhum (app em segundo plano): o tempo segue.
    const t = elapsedSec(clock, 1_000_000 + 200_000);
    expect(t).toBe(200);
    expect(viewAt(timeline, t, 7)).toMatchObject({ phase: "work", stepIndex: 4 });
    expect(stepEndAt(clock, timeline.steps[4])).toBe(1_000_000 + 285_000);
  });
});

describe("pausa", () => {
  it("o tempo para na pausa e o fim do passo anda junto", () => {
    let clock = startClock(0);
    clock = pauseClock(clock, 50_000);
    expect(elapsedSec(clock, 90_000)).toBe(50);
    clock = resumeClock(clock, 90_000);
    expect(clock.pausedMs).toBe(40_000);
    expect(elapsedSec(clock, 100_000)).toBe(60);
    expect(stepEndAt(clock, timeline.steps[2])).toBe(165_000);
  });

  it("pausar duas vezes não perde a primeira hora", () => {
    const clock = pauseClock(pauseClock(startClock(0), 10_000), 20_000);
    expect(clock.pausedAt).toBe(10_000);
    expect(resumeClock(startClock(0), 5_000).pausedMs).toBe(0);
  });

  it("pular o descanso vai para o início do próximo round", () => {
    const now = 130_000;
    const clock = skipStep(startClock(0), timeline, now);
    expect(elapsedSec(clock, now)).toBeCloseTo(185);
  });
});

describe("trabalho e rounds", () => {
  it("conta só segmentos de trabalho", () => {
    expect(workSecAt(timeline, 5)).toBe(0);
    expect(workSecAt(timeline, 125)).toBe(120);
    expect(workSecAt(timeline, 150)).toBe(120);
    expect(workSecAt(timeline, 999)).toBe(240);
    expect(roundsDoneAt(timeline, 150)).toBe(1);
    expect(roundsDoneAt(timeline, 305)).toBe(2);
  });

  it("descanso do Tabata não é trabalho", () => {
    const tabata = buildTimeline({ kind: "shadow", title: "T", rounds: [{ title: "a", cues: "", templateId: "tabata" }] }, templates, 0);
    expect(workSecAt(tabata, 30)).toBe(20);
    expect(viewAt(tabata, 25, 7).phase).toBe("rest");
  });
});
