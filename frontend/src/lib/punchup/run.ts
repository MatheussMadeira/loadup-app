import type {
  CompletePunchupPayload,
  PunchupEquipment,
  PunchupLevel,
  PunchupPain,
  PunchupSkippedRound,
  SessionBlock,
} from "@/types/punchup";

import {
  EngineClock,
  elapsedSec,
  jumpClock,
  pauseClock,
  resumeClock,
  roundsDoneAt,
  roundToSkip,
  skipRoundTarget,
  startClock,
  Timeline,
  workSecAt,
} from "./engine";
import { BLOCK_TRANSITION_SEC } from "./plan";

/**
 * O treino do PunchUp em andamento, guardado no aparelho: fechar o app,
 * apagar a tela ou ficar sem rede não perde nada. Tudo com hora de parede
 * (epoch ms), então reabrir recalcula onde o round está.
 */
export interface PunchupRun {
  v: 1;
  userId: string;
  /** clientId da sessão no backend (idempotência da fila offline). */
  clientId: string;
  slug: string;
  level: PunchupLevel;
  isTest: boolean;
  title: string;
  short: boolean;
  equipment: PunchupEquipment[];
  /** Dia do treino no aparelho (YYYY-MM-DD). */
  date: string;
  startedAt: number;
  blockIndex: number;
  stage: "block" | "transition" | "finish";
  /** Relógio do bloco de rounds (null nos blocos de itens). */
  clock: EngineClock | null;
  transitionEndsAt: number | null;
  /** Bloco de itens: volta atual (1…) e itens marcados nela. */
  lap: number;
  checked: number[];
  /** Descanso entre voltas do circuito. */
  lapRestEndsAt: number | null;
  /** Trabalho e rounds de shadow dos blocos já encerrados. */
  workSecDone: number;
  shadowRoundsDone: number;
  /** Rounds feitos de corda e shadow (treino salvo antes do "pular round" não tem). */
  roundsDone?: number;
  /** Rounds pulados (pular round ou bloco). */
  skippedRounds?: PunchupSkippedRound[];
  pain: PunchupPain | null;
  endedEarly: boolean;
  completedAt: number | null;
}

/** O que um bloco deixou feito: trabalho, rounds de shadow e rounds de corda + shadow. */
export interface BlockDone {
  workSec: number;
  shadowRounds: number;
  rounds?: number;
}

/** Rounds pulados de um bloco (índices). */
export const skippedIn = (run: PunchupRun, blockIndex: number): number[] =>
  (run.skippedRounds ?? []).filter((s) => s.blockIndex === blockIndex).map((s) => s.round);

/** Marca rounds do bloco como pulados (sem repetir). */
export function markSkipped(run: PunchupRun, blockIndex: number, block: SessionBlock, rounds: number[]): PunchupRun {
  if (block.kind !== "rope" && block.kind !== "shadow") return run;
  const kind = block.kind;
  const already = new Set(skippedIn(run, blockIndex));
  const added = rounds
    .filter((i) => !already.has(i) && i >= 0 && i < (block.rounds?.length ?? 0))
    .map((round) => ({ blockIndex, kind, round, ...(block.rounds![round].title && { title: block.rounds![round].title }) }));
  if (!added.length) return run;
  return { ...run, skippedRounds: [...(run.skippedRounds ?? []), ...added] };
}

/** Rounds de corda e shadow planejados na sessão. */
export const plannedRounds = (blocks: SessionBlock[]) =>
  blocks.filter((b) => b.kind === "rope" || b.kind === "shadow").reduce((n, b) => n + (b.rounds?.length ?? 0), 0);

export const isRoundBlock = (block: SessionBlock | undefined) => !!block?.rounds?.length;

function blockStart(run: PunchupRun, blocks: SessionBlock[], index: number, now: number): PunchupRun {
  return {
    ...run,
    blockIndex: index,
    stage: "block",
    clock: isRoundBlock(blocks[index]) ? startClock(now) : null,
    transitionEndsAt: null,
    lap: 1,
    checked: [],
    lapRestEndsAt: null,
  };
}

export function newRun(
  input: Pick<PunchupRun, "userId" | "clientId" | "slug" | "level" | "isTest" | "title" | "short" | "equipment" | "date">,
  blocks: SessionBlock[],
  now: number,
): PunchupRun {
  const base: PunchupRun = {
    v: 1,
    ...input,
    startedAt: now,
    blockIndex: 0,
    stage: "block",
    clock: null,
    transitionEndsAt: null,
    lap: 1,
    checked: [],
    lapRestEndsAt: null,
    workSecDone: 0,
    shadowRoundsDone: 0,
    pain: null,
    endedEarly: false,
    completedAt: null,
  };
  return blockStart(base, blocks, 0, now);
}

/** Bloco encerrado (feito ou pulado) com o trabalho dele: vai para a troca de bloco ou para o fim. */
export function finishBlock(
  run: PunchupRun,
  blocks: SessionBlock[],
  done: BlockDone,
  now: number,
): PunchupRun {
  const next: PunchupRun = {
    ...run,
    workSecDone: run.workSecDone + done.workSec,
    shadowRoundsDone: run.shadowRoundsDone + done.shadowRounds,
    roundsDone: (run.roundsDone ?? 0) + (done.rounds ?? 0),
    clock: null,
  };
  if (run.blockIndex >= blocks.length - 1) {
    return { ...next, stage: "finish", completedAt: now };
  }
  return { ...next, stage: "transition", transitionEndsAt: now + BLOCK_TRANSITION_SEC * 1000 };
}

/** O que o bloco de rounds deixou feito até t, sem os rounds pulados. */
export function blockDoneAt(timeline: Timeline, t: number, block: SessionBlock, skipped: readonly number[]): BlockDone {
  const rounds = roundsDoneAt(timeline, t, skipped);
  return { workSec: workSecAt(timeline, t, skipped), shadowRounds: block.kind === "shadow" ? rounds : 0, rounds };
}

/**
 * Pula um round do bloco atual ("Pular próximo round" no descanso, "Pular
 * este round" na pausa): registra e leva o relógio (pausado segue pausado).
 */
export function skipRound(run: PunchupRun, block: SessionBlock, timeline: Timeline, roundIndex: number, now: number): PunchupRun {
  if (!run.clock || run.stage !== "block") return run;
  const target = skipRoundTarget(timeline, roundIndex, elapsedSec(run.clock, now));
  return { ...markSkipped(run, run.blockIndex, block, [roundIndex]), clock: jumpClock(run.clock, target, now) };
}

/** "Pular para o próximo bloco" no descanso: os rounds que faltam ficam pulados; o feito conta. */
export function skipRestOfBlock(run: PunchupRun, blocks: SessionBlock[], timeline: Timeline, now: number): PunchupRun {
  const block = blocks[run.blockIndex];
  if (!run.clock || run.stage !== "block" || !block?.rounds) return run;
  const t = elapsedSec(run.clock, now);
  const from = roundToSkip(timeline, t) ?? block.rounds.length;
  const rest = block.rounds.map((_, i) => i).filter((i) => i >= from);
  const marked = markSkipped(run, run.blockIndex, block, rest);
  return finishBlock(marked, blocks, blockDoneAt(timeline, t, block, skippedIn(marked, run.blockIndex)), now);
}

/** "Começar agora" ou o fim da contagem da troca de bloco. */
export function startNextBlock(run: PunchupRun, blocks: SessionBlock[], now: number): PunchupRun {
  if (run.stage !== "transition") return run;
  return blockStart(run, blocks, Math.min(run.blockIndex + 1, blocks.length - 1), now);
}

/** "Pular para o próximo bloco" na troca: o próximo conta como pulado (sem trabalho; rounds dele registrados). */
export function skipNextBlock(run: PunchupRun, blocks: SessionBlock[], now: number): PunchupRun {
  if (run.stage !== "transition") return run;
  const index = run.blockIndex + 1;
  const next = blocks[index];
  const marked = next?.rounds ? markSkipped(run, index, next, next.rounds.map((_, i) => i)) : run;
  return finishBlock({ ...marked, blockIndex: index }, blocks, { workSec: 0, shadowRounds: 0 }, now);
}

/** Encerrar aqui (pausa, dor): o que foi feito do bloco atual conta. */
export function endEarly(run: PunchupRun, partial: BlockDone, now: number): PunchupRun {
  return {
    ...run,
    workSecDone: run.workSecDone + partial.workSec,
    shadowRoundsDone: run.shadowRoundsDone + partial.shadowRounds,
    roundsDone: (run.roundsDone ?? 0) + (partial.rounds ?? 0),
    clock: run.clock ? pauseClock(run.clock, now) : null,
    stage: "finish",
    endedEarly: true,
    completedAt: now,
  };
}

export const pauseRun = (run: PunchupRun, now: number): PunchupRun =>
  run.clock ? { ...run, clock: pauseClock(run.clock, now) } : run;

export const resumeRun = (run: PunchupRun, now: number): PunchupRun =>
  run.clock ? { ...run, clock: resumeClock(run.clock, now) } : run;

export function toggleItem(run: PunchupRun, index: number): PunchupRun {
  const checked = run.checked.includes(index) ? run.checked.filter((i) => i !== index) : [...run.checked, index];
  return { ...run, checked };
}

/** "Concluir volta": próxima volta (com o descanso) ou o fim do bloco de itens. */
export function completeLap(run: PunchupRun, block: SessionBlock, now: number): { run: PunchupRun; blockDone: boolean } {
  const laps = block.kind === "circuit" ? (block.laps ?? 1) : 1;
  if (run.lap >= laps) return { run, blockDone: true };
  const rest = block.restBetweenLapsSec ?? 0;
  return {
    run: { ...run, lap: run.lap + 1, checked: [], lapRestEndsAt: rest > 0 ? now + rest * 1000 : null },
    blockDone: false,
  };
}

export interface FinishForm {
  completedAll: boolean;
  breath: number;
  technique: number;
  effort: number;
  note: string;
}

export function completionPayload(run: PunchupRun, form: FinishForm): CompletePunchupPayload {
  const completedAt = run.completedAt ?? Date.now();
  return {
    slug: run.slug,
    short: run.short,
    equipment: run.equipment,
    date: run.date,
    startedAt: new Date(run.startedAt).toISOString(),
    completedAt: new Date(completedAt).toISOString(),
    workSec: Math.max(0, Math.round(run.workSecDone)),
    durationSec: Math.max(0, Math.round((completedAt - run.startedAt) / 1000)),
    shadowRoundsDone: run.shadowRoundsDone,
    completedAll: form.completedAll && run.pain?.outcome !== "stopped" && !run.skippedRounds?.length,
    breath: form.breath,
    technique: form.technique,
    effort: form.effort,
    ...(form.note.trim() && { note: form.note.trim() }),
    ...(run.pain && { pain: run.pain }),
    ...(run.skippedRounds?.length && { skippedRounds: run.skippedRounds }),
    endedEarly: run.endedEarly,
  };
}

// ─────────── Guardado no aparelho ───────────

const RUN_KEY = "loadup-punchup-run";
/** Avisa quem mostra o treino fora da tela dele (botão flutuante). */
export const RUN_CHANGED_EVENT = "punchup-run-changed";

export function loadRun(userId: string | null): PunchupRun | null {
  if (typeof localStorage === "undefined" || !userId) return null;
  try {
    const raw = localStorage.getItem(RUN_KEY);
    const run = raw ? (JSON.parse(raw) as PunchupRun) : null;
    return run?.v === 1 && run.userId === userId ? run : null;
  } catch {
    return null;
  }
}

export function saveRun(run: PunchupRun | null): void {
  if (typeof localStorage === "undefined") return;
  if (run) localStorage.setItem(RUN_KEY, JSON.stringify(run));
  else localStorage.removeItem(RUN_KEY);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(RUN_CHANGED_EVENT));
}

/** Treino largado há mais de 12 h não volta sozinho. */
export const isStaleRun = (run: PunchupRun, now: number) => now - run.startedAt > 12 * 3600_000;
