import type { RoundSegment, SessionBlock } from "@/types/punchup";

import { CallContext, callsForRound, RoundCall } from "./calls";
import type { TemplateMap } from "./plan";

/**
 * Motor do round (SPEC "Motor do round"). O tempo sai da hora de início do
 * bloco e das pausas (cada passo termina em startedAt + pausas + endSec),
 * nunca de uma contagem: com a tela apagada ou o app em segundo plano, a
 * volta recupera o atraso e só o último aviso toca.
 *
 * Tudo aqui é puro (sem relógio, sem áudio): a tela chama `viewAt` e
 * `eventsBetween` a cada quadro com o tempo decorrido. As chamadas da voz
 * (P4) são montadas uma vez, com semente, em `buildTimeline` (calls.ts).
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
  /** Combos do round (prévia no preparar e no descanso). */
  combos: string[];
  /** Chamadas do segmento, com hora marcada (vazio fora dos segmentos). */
  calls: RoundCall[];
}

export interface Timeline {
  steps: EngineStep[];
  totalSec: number;
  /** Segmentos de cada round, para a barra de segmentos. */
  /** roundIndex: posição do round no bloco (um modelo que falta não entra). */
  rounds: Array<{ roundIndex: number; startSec: number; endSec: number; segments: RoundSegment[] }>;
}

export interface TimelineOptions {
  prepareSec?: number;
  /** Biblioteca, nível, cadência e semente das chamadas. Sem isso: só os combos do round, a cada 7 s. */
  calls?: CallContext;
}

const FALLBACK_CALLS: CallContext = { level: "intermediate", cadence: { minSec: 7, maxSec: 7 }, seed: "punchup" };

/** Linha do tempo de um bloco de rounds (corda ou shadow): preparar, rounds e descansos. */
export function buildTimeline(block: SessionBlock, templates: TemplateMap, options: TimelineOptions | number = {}): Timeline {
  const opts = typeof options === "number" ? { prepareSec: options } : options;
  const prepareSec = opts.prepareSec ?? PREPARE_SEC;
  const callContext = opts.calls ?? FALLBACK_CALLS;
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
      calls: [],
    });
    t = prepareSec;
  }
  specs.forEach((round, roundIndex) => {
    const template = templates.get(round.templateId);
    if (!template) return;
    const roundStart = t;
    const roundEnd = roundStart + template.segments.reduce((s, seg) => s + seg.durationSec, 0);
    rounds.push({ roundIndex, startSec: roundStart, endSec: roundEnd, segments: template.segments });
    const calls = callsForRound(round, template.segments, roundStart, block.kind, callContext, roundIndex);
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
        combos: round.combos ?? [],
        calls: calls[segIndex] ?? [],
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
        calls: [],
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
  /** Chamada da vez (antes da primeira do segmento: a primeira, como prévia). */
  call: RoundCall | null;
  /** Combo da chamada da vez (combo ou defesa) e quando a voz chama a próxima. */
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

export function viewAt(timeline: Timeline, t: number): EngineView {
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
      call: null,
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
      call: null,
      combo: null,
      nextComboInSec: null,
      roundProgress: 0,
    };
  }
  const roundRemaining = Math.ceil(step.roundEndSec - time - 1e-9);
  const roundLen = step.roundEndSec - step.roundStartSec;
  const type = step.segment?.type;
  let call: RoundCall | null = null;
  let next: RoundCall | null = null;
  for (const c of step.calls) {
    // Lembrete (P5) é só voz: não troca o que está na tela.
    if (c.kind === "reminder") continue;
    if (c.atSec <= time) call = c;
    else {
      next = c;
      break;
    }
  }
  if (!call) call = step.calls.find((c) => c.kind !== "reminder") ?? null;
  const repeats = next && call && next.kind === call.kind && (next.kind === "combo" || next.kind === "defense" || next.kind === "drill");
  const nextComboInSec = repeats && call!.atSec <= time ? Math.ceil(next!.atSec - time - 1e-9) : null;
  return {
    done: false,
    stepIndex,
    step,
    phase: type === "burst" ? "burst" : type === "rest" ? "rest" : "work",
    clockSec: roundRemaining,
    stepRemainingSec,
    last10: roundLen >= LAST10_MIN_ROUND_SEC && roundRemaining <= 10,
    call,
    combo: call?.combo ?? null,
    nextComboInSec,
    roundProgress: roundLen > 0 ? Math.min(1, (time - step.roundStartSec) / roundLen) : 0,
  };
}

export type EngineEventType = "bell" | "bell3" | "segment" | "last10" | "beep" | "combo" | "blockDone";

export interface EngineEvent {
  type: EngineEventType;
  atSec: number;
  combo?: string;
  /** Chamada da voz (evento "combo"). */
  call?: RoundCall;
  /** Bipe da contagem: 3, 2 ou 1. */
  n?: number;
}

/** Avisos com hora em (from, to]: sinos, troca de segmento, 10 s finais, bipes, combos, fim do bloco. */
export function eventsBetween(timeline: Timeline, from: number, to: number): EngineEvent[] {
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
      for (const call of step.calls) {
        if (within(call.atSec)) out.push({ type: "combo", atSec: call.atSec, combo: call.combo, call });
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

/** Trabalho feito até t (segmentos que não são descanso), sem os rounds pulados. */
export function workSecAt(timeline: Timeline, t: number, skipped: readonly number[] = []): number {
  let work = 0;
  for (const step of timeline.steps) {
    if (step.kind !== "segment" || step.segment?.type === "rest") continue;
    if (skipped.includes(step.roundIndex)) continue;
    work += Math.max(0, Math.min(step.endSec, t) - step.startSec);
  }
  return Math.floor(work);
}

export function roundsDoneAt(timeline: Timeline, t: number, skipped: readonly number[] = []): number {
  return timeline.rounds.filter((r) => r.endSec <= t && !skipped.includes(r.roundIndex)).length;
}

/** Round que "pular" atinge em t: o atual no round e no preparar, o próximo no descanso. */
export function roundToSkip(timeline: Timeline, t: number): number | null {
  if (t >= timeline.totalSec) return null;
  const step = timeline.steps[stepIndexAt(timeline, t)];
  return step ? step.roundIndex : null;
}

/**
 * Para onde o relógio vai ao pular o round. No meio dele: o descanso depois
 * dele (inteiro). No descanso antes dele: o descanso seguinte, com o mesmo
 * tempo que faltava (não ganha descanso a mais). Último round: fim do bloco.
 */
export function skipRoundTarget(timeline: Timeline, roundIndex: number, t: number): number {
  const round = timeline.rounds.find((r) => r.roundIndex === roundIndex);
  if (!round) return t;
  const step = timeline.steps[stepIndexAt(timeline, t)];
  if (step && step.kind !== "segment" && step.roundIndex === roundIndex) {
    const nextRest = timeline.steps.find((s) => s.kind === "rest" && s.roundIndex === roundIndex + 1);
    if (nextRest) return Math.max(nextRest.startSec, nextRest.endSec - Math.max(0, step.endSec - t));
  }
  return Math.max(t, round.endSec);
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

/** Leva o relógio para o segundo `target` do bloco (pausado continua pausado). */
export function jumpClock(clock: EngineClock, target: number, now: number): EngineClock {
  const t = elapsedSec(clock, now);
  return { ...clock, startedAt: clock.startedAt - (target - t) * 1000 };
}

/** Pula para o fim do passo atual (ex.: "Pular descanso"). */
export function skipStep(clock: EngineClock, timeline: Timeline, now: number): EngineClock {
  const t = elapsedSec(clock, now);
  const step = timeline.steps[stepIndexAt(timeline, t)];
  if (!step) return clock;
  return { ...clock, startedAt: clock.startedAt - (step.endSec - t) * 1000 };
}
