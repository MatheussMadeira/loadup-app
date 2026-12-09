import type {
  CompletePunchupPayload,
  PunchupEquipment,
  PunchupLevel,
  PunchupPain,
  SessionBlock,
} from "@/types/punchup";

import { EngineClock, pauseClock, resumeClock, startClock } from "./engine";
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
  pain: PunchupPain | null;
  endedEarly: boolean;
  completedAt: number | null;
}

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
  done: { workSec: number; shadowRounds: number },
  now: number,
): PunchupRun {
  const next: PunchupRun = {
    ...run,
    workSecDone: run.workSecDone + done.workSec,
    shadowRoundsDone: run.shadowRoundsDone + done.shadowRounds,
    clock: null,
  };
  if (run.blockIndex >= blocks.length - 1) {
    return { ...next, stage: "finish", completedAt: now };
  }
  return { ...next, stage: "transition", transitionEndsAt: now + BLOCK_TRANSITION_SEC * 1000 };
}

/** "Começar agora" ou o fim da contagem da troca de bloco. */
export function startNextBlock(run: PunchupRun, blocks: SessionBlock[], now: number): PunchupRun {
  if (run.stage !== "transition") return run;
  return blockStart(run, blocks, Math.min(run.blockIndex + 1, blocks.length - 1), now);
}

/** "Pular este bloco" na troca: o próximo conta como pulado (sem trabalho). */
export function skipNextBlock(run: PunchupRun, blocks: SessionBlock[], now: number): PunchupRun {
  if (run.stage !== "transition") return run;
  const moved = { ...run, blockIndex: run.blockIndex + 1 };
  return finishBlock(moved, blocks, { workSec: 0, shadowRounds: 0 }, now);
}

/** Encerrar aqui (pausa, dor): o que foi feito do bloco atual conta. */
export function endEarly(run: PunchupRun, partial: { workSec: number; shadowRounds: number }, now: number): PunchupRun {
  return {
    ...run,
    workSecDone: run.workSecDone + partial.workSec,
    shadowRoundsDone: run.shadowRoundsDone + partial.shadowRounds,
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
    completedAll: form.completedAll && run.pain?.outcome !== "stopped",
    breath: form.breath,
    technique: form.technique,
    effort: form.effort,
    ...(form.note.trim() && { note: form.note.trim() }),
    ...(run.pain && { pain: run.pain }),
  };
}

// ─────────── Guardado no aparelho ───────────

const RUN_KEY = "loadup-punchup-run";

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
}

/** Treino largado há mais de 12 h não volta sozinho. */
export const isStaleRun = (run: PunchupRun, now: number) => now - run.startedAt > 12 * 3600_000;
