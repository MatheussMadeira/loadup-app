import type { RoundSegment, SessionBlock } from "@/types/punchup";

import type { TemplateMap } from "./plan";

/**
 * Motor do round (SPEC "Motor do round"). O tempo sai da hora de início do
 * bloco e das pausas (cada passo termina em startedAt + pausas + endSec),
 * nunca de uma contagem: com a tela apagada ou o app em segundo plano, a
 * volta recupera o atraso e só o último aviso toca.
 *
 * Tudo aqui é puro (sem relógio, sem áudio): a tela chama `viewAt` e
 * `eventsBetween` a cada quadro com o tempo decorrido.
 */

export const PREPARE_SEC = 5;
/** Volta ao app depois de mais que isto: só o último aviso toca. */
export const CATCH_UP_GAP_SEC = 2;
/** Rounds mais curtos que isto não têm o aviso dos 10 s finais. */
const LAST10_MIN_ROUND_SEC = 30;

export type StepKind = "prepare" | "segment" | "rest";

export interface EngineStep {
  kind: StepKind;
  startSec: number;
  endSec: number;
  /** Round do passo (no descanso e no preparar: o próximo round). */
  roundIndex: number;
  roundCount: number;
  roundTitle: string;
  cues: string;
  roundStartSec: number;
  roundEndSec: number;
  segIndex: number;
  segCount: number;
  segment: RoundSegment | null;
  /** Combos do segmento (os do modelo ou, sem eles, os do round). */
  combos: string[];
}

export interface Timeline {
  steps: EngineStep[];
  totalSec: number;
  /** Segmentos de cada round, para a barra de segmentos. */
  rounds: Array<{ startSec: number; endSec: number; segments: RoundSegment[] }>;
}

/** Linha do tempo de um bloco de rounds (corda ou shadow): preparar, rounds e descansos. */
export function buildTimeline(block: SessionBlock, templates: TemplateMap, prepareSec = PREPARE_SEC): Timeline {
  const steps: EngineStep[] = [];
  const rounds: Timeline["rounds"] = [];
  const specs = block.rounds ?? [];
  let t = 0;
  const firstRound = specs[0];
  if (prepareSec > 0 && firstRound) {
    steps.push({
      kind: "prepare",
      startSec: 0,
      endSec: prepareSec,
      roundIndex: 0,
      roundCount: specs.length,
      roundTitle: firstRound.title,
      cues: firstRound.cues,
      roundStartSec: prepareSec,
      roundEndSec: prepareSec,
      segIndex: 0,
      segCount: 0,
      segment: null,
      combos: firstRound.combos ?? [],
    });
    t = prepareSec;
  }
  specs.forEach((round, roundIndex) => {
    const template = templates.get(round.templateId);
    if (!template) return;
    const roundStart = t;
    const roundEnd = roundStart + template.segments.reduce((s, seg) => s + seg.durationSec, 0);
    rounds.push({ startSec: roundStart, endSec: roundEnd, segments: template.segments });
    template.segments.forEach((segment, segIndex) => {
      steps.push({
        kind: "segment",
        startSec: t,
        endSec: t + segment.durationSec,
        roundIndex,
        roundCount: specs.length,
        roundTitle: round.title,
        cues: round.cues,
        roundStartSec: roundStart,
        roundEndSec: roundEnd,
        segIndex,
        segCount: template.segments.length,
        segment,
        combos: segment.type === "combo" ? (segment.combos ?? round.combos ?? []) : [],
      });
      t += segment.durationSec;
    });
    const next = specs[roundIndex + 1];
    if (next && template.restBetweenRoundsSec > 0) {
      steps.push({
        kind: "rest",
        startSec: t,
        endSec: t + template.restBetweenRoundsSec,
        roundIndex: roundIndex + 1,
        roundCount: specs.length,
        roundTitle: next.title,
        cues: next.cues,
        roundStartSec: t + template.restBetweenRoundsSec,
        roundEndSec: t + template.restBetweenRoundsSec,
        segIndex: 0,
        segCount: 0,
        segment: null,
        combos: next.combos ?? [],
      });
      t += template.restBetweenRoundsSec;
    }
  });
  return { steps, totalSec: t, rounds };
}

export type Phase = "prepare" | "work" | "burst" | "rest";

export interface EngineView {
  done: boolean;
  stepIndex: number;
  step: EngineStep | null;
  phase: Phase;
  /** Segundos que faltam no relógio grande: o round (no trabalho) ou o passo (preparar, descanso). */
  clockSec: number;
  /** Segundos que faltam no passo (segmento). */
  stepRemainingSec: number;
  last10: boolean;
  /** Combo da vez e quando a voz chama o próximo. */
  combo: string | null;
  nextComboInSec: number | null;
  /** Posição do marcador "agora" no round (0–1). */
  roundProgress: number;
}

export function stepIndexAt(timeline: Timeline, t: number): number {
  const { steps } = timeline;
  for (let i = 0; i < steps.length; i++) if (t < steps[i].endSec) return i;
  return steps.length;
}

export function viewAt(timeline: Timeline, t: number, voiceEverySec: number): EngineView {
  const stepIndex = stepIndexAt(timeline, Math.max(0, t));
  const step = timeline.steps[stepIndex] ?? null;
  if (!step) {
    return {
      done: true,
      stepIndex,
      step: null,
      phase: "rest",
      clockSec: 0,
      stepRemainingSec: 0,
      last10: false,
      combo: null,
      nextComboInSec: null,
      roundProgress: 1,
    };
  }
  const time = Math.max(step.startSec, t);
  const stepRemainingSec = Math.ceil(step.endSec - time - 1e-9);
  if (step.kind !== "segment") {
    return {
      done: false,
      stepIndex,
      step,
      phase: step.kind === "prepare" ? "prepare" : "rest",
      clockSec: stepRemainingSec,
      stepRemainingSec,
      last10: false,
      combo: null,
      nextComboInSec: null,
      roundProgress: 0,
    };
  }
  const roundRemaining = Math.ceil(step.roundEndSec - time - 1e-9);
  const roundLen = step.roundEndSec - step.roundStartSec;
  const type = step.segment?.type;
  let combo: string | null = null;
  let nextComboInSec: number | null = null;
  if (step.combos.length) {
    const tIn = time - step.startSec;
    const k = Math.floor(tIn / voiceEverySec);
    combo = step.combos[k % step.combos.length];
    const nextAt = step.startSec + (k + 1) * voiceEverySec;
    nextComboInSec = nextAt < step.endSec ? Math.ceil(nextAt - time - 1e-9) : null;
  }
  return {
    done: false,
    stepIndex,
    step,
    phase: type === "burst" ? "burst" : type === "rest" ? "rest" : "work",
    clockSec: roundRemaining,
    stepRemainingSec,
    last10: roundLen >= LAST10_MIN_ROUND_SEC && roundRemaining <= 10,
    combo,
    nextComboInSec,
    roundProgress: roundLen > 0 ? Math.min(1, (time - step.roundStartSec) / roundLen) : 0,
  };
}

export type EngineEventType = "bell" | "bell3" | "segment" | "last10" | "beep" | "combo" | "blockDone";

export interface EngineEvent {
  type: EngineEventType;
  atSec: number;
  combo?: string;
  /** Bipe da contagem: 3, 2 ou 1. */
  n?: number;
}

/** Avisos com hora em (from, to]: sinos, troca de segmento, 10 s finais, bipes, combos, fim do bloco. */
export function eventsBetween(timeline: Timeline, from: number, to: number, voiceEverySec: number): EngineEvent[] {
  if (to <= from) return [];
  const out: EngineEvent[] = [];
  const within = (at: number) => at > from && at <= to;
  for (const round of timeline.rounds) {
    const last10At = round.endSec - 10;
    if (round.endSec - round.startSec >= LAST10_MIN_ROUND_SEC && within(last10At)) {
      out.push({ type: "last10", atSec: last10At });
    }
  }
  for (const step of timeline.steps) {
    if (step.endSec < from) continue;
    if (step.startSec > to) break;
    if (step.kind === "segment") {
      if (within(step.startSec)) out.push({ type: step.segIndex === 0 ? "bell" : "segment", atSec: step.startSec });
      if (step.combos.length) {
        for (let k = 0, at = step.startSec; at < step.endSec; k++, at = step.startSec + k * voiceEverySec) {
          if (within(at)) out.push({ type: "combo", atSec: at, combo: step.combos[k % step.combos.length] });
        }
      }
    } else {
      if (step.kind === "rest" && within(step.startSec)) out.push({ type: "bell3", atSec: step.startSec });
      if (step.endSec - step.startSec > 3) {
        for (const n of [3, 2, 1]) {
          const at = step.endSec - n;
          if (within(at)) out.push({ type: "beep", atSec: at, n });
        }
      }
    }
  }
  if (within(timeline.totalSec)) {
    out.push({ type: "bell3", atSec: timeline.totalSec }, { type: "blockDone", atSec: timeline.totalSec });
  }
  return out.sort((a, b) => a.atSec - b.atSec);
}

/**
 * O que tocar de uma passada. Passada normal: tudo. Volta ao app (salto
 * maior que CATCH_UP_GAP_SEC): só o último aviso, sem combo atrasado.
 */
export function eventsToPlay(events: EngineEvent[], gapSec: number): EngineEvent[] {
  if (gapSec <= CATCH_UP_GAP_SEC) return events;
  const sound = events.filter((e) => e.type !== "combo" && e.type !== "blockDone");
  const last = sound[sound.length - 1];
  const done = events.find((e) => e.type === "blockDone");
  return [...(last ? [last] : []), ...(done ? [done] : [])];
}

/** Trabalho feito até t (segmentos que não são descanso). */
export function workSecAt(timeline: Timeline, t: number): number {
  let work = 0;
  for (const step of timeline.steps) {
    if (step.kind !== "segment" || step.segment?.type === "rest") continue;
    work += Math.max(0, Math.min(step.endSec, t) - step.startSec);
  }
  return Math.floor(work);
}

export function roundsDoneAt(timeline: Timeline, t: number): number {
  return timeline.rounds.filter((r) => r.endSec <= t).length;
}

// ─────────── Relógio (hora de início + pausas) ───────────

export interface EngineClock {
  /** Epoch ms do início do bloco. */
  startedAt: number;
  pausedAt: number | null;
  pausedMs: number;
}

export const startClock = (now: number): EngineClock => ({ startedAt: now, pausedAt: null, pausedMs: 0 });

export function elapsedSec(clock: EngineClock, now: number): number {
  return ((clock.pausedAt ?? now) - clock.startedAt - clock.pausedMs) / 1000;
}

export function pauseClock(clock: EngineClock, now: number): EngineClock {
  return clock.pausedAt !== null ? clock : { ...clock, pausedAt: now };
}

export function resumeClock(clock: EngineClock, now: number): EngineClock {
  if (clock.pausedAt === null) return clock;
  return { ...clock, pausedAt: null, pausedMs: clock.pausedMs + Math.max(0, now - clock.pausedAt) };
}

/** Hora (epoch ms) em que o passo termina, com as pausas até agora. */
export function stepEndAt(clock: EngineClock, step: Pick<EngineStep, "endSec">): number {
  return clock.startedAt + clock.pausedMs + step.endSec * 1000;
}

/** Pula para o fim do passo atual (ex.: "Pular descanso"). */
export function skipStep(clock: EngineClock, timeline: Timeline, now: number): EngineClock {
  const t = elapsedSec(clock, now);
  const step = timeline.steps[stepIndexAt(timeline, t)];
  if (!step) return clock;
  return { ...clock, startedAt: clock.startedAt - (step.endSec - t) * 1000 };
}
