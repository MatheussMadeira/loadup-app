import type { PunchupLevel } from './types';

/**
 * Regras de XP e de subida de nível (docs/punchup-metodologia.md, seção
 * "Sistema de progressão"). Funções puras: a P1 liga isto aos modelos.
 */

export const LEVELS: PunchupLevel[] = ['beginner', 'intermediate', 'advanced'];

export const LEVEL_LABEL: Record<PunchupLevel, string> = {
  beginner: 'Iniciante',
  intermediate: 'Intermediário',
  advanced: 'Avançado',
};

/** XP base por completar a sessão inteira, por nível. */
export const SESSION_BASE_XP: Record<PunchupLevel, number> = {
  beginner: 80,
  intermediate: 100,
  advanced: 120,
};
/** XP por minuto de trabalho (rounds e circuito; descansos e aquecimento não contam). */
export const XP_PER_WORK_MINUTE = 2;
/** Versão curta: fração do XP base. */
export const SHORT_BASE_FACTOR = 0.6;
/** Não completou todos os rounds (inclui parar por dor): fração do XP base. */
export const PARTIAL_BASE_FACTOR = 0.5;
/** Bônus ao passar na prova. */
export const TEST_PASSED_BONUS_XP = 100;

/** XP do nível necessário para liberar a prova. */
export const LEVEL_XP_TARGET: Record<PunchupLevel, number> = {
  beginner: 700,
  intermediate: 1200,
  advanced: 1500,
};

export interface SessionXpInput {
  level: PunchupLevel;
  /** Segundos de trabalho efetivamente feitos (o motor do round mede). */
  workSec: number;
  completedAll: boolean;
  /**
   * Encerrou antes do fim (fator 0,5). Ausente: vale !completedAll, como antes.
   * Round pulado não é parcial: só deixa de somar o trabalho dele.
   */
  partial?: boolean;
  short: boolean;
  testPassed?: boolean;
}

export function sessionXp(input: SessionXpInput): number {
  const base = SESSION_BASE_XP[input.level];
  const partial = input.partial ?? !input.completedAll;
  const factor = partial ? PARTIAL_BASE_FACTOR : input.short ? SHORT_BASE_FACTOR : 1;
  const work = Math.floor(Math.max(0, input.workSec) / 60) * XP_PER_WORK_MINUTE;
  return Math.round(base * factor) + work + (input.testPassed ? TEST_PASSED_BONUS_XP : 0);
}

// ─────────── Boxe na academia ───────────

/** Toque em "Fiz boxe hoje", sem detalhes. */
export const GYM_QUICK_XP = 30;
export const GYM_XP_PER_MINUTE = 1;
export const GYM_MAX_MINUTES = 120;
export const GYM_INTENSE_BONUS_XP = 15;
/** Limite de XP do boxe na academia por dia (São Paulo), somando registros. */
export const GYM_DAILY_CAP_XP = 120;

export interface GymXpInput {
  durationMin?: number | null;
  moreIntense?: boolean;
}

/** XP de um registro de academia, antes do limite diário. */
export function gymXpRaw(input: GymXpInput): number {
  if (!input.durationMin) return GYM_QUICK_XP;
  const minutes = Math.min(GYM_MAX_MINUTES, Math.max(0, Math.round(input.durationMin)));
  return (
    Math.max(GYM_QUICK_XP, minutes * GYM_XP_PER_MINUTE) +
    (input.moreIntense ? GYM_INTENSE_BONUS_XP : 0)
  );
}

/** XP que o registro vale de fato, dado o XP de academia já ganho no dia. */
export function gymXpCapped(input: GymXpInput, alreadyToday: number): number {
  return Math.max(0, Math.min(gymXpRaw(input), GYM_DAILY_CAP_XP - Math.max(0, alreadyToday)));
}

// ─────────── Subida de nível ───────────

export const FEEDBACK_MIN_AVERAGE = 6;
export const FEEDBACK_WINDOW = 3;
export const TEST_MIN_TECHNIQUE = 6;
export const TEST_MIN_BREATH = 5;

export interface LevelState {
  level: PunchupLevel;
  /** XP ganho desde que o nível começou (sessões + academia). */
  levelXp: number;
  /** Slugs das sessões (não prova) do nível concluídas com "completei todos" ao menos uma vez. */
  completedSlugs: string[];
  /** Slugs das sessões (não prova) do nível. */
  levelSlugs: string[];
  /** Feedback das últimas sessões do nível, mais recente primeiro. */
  recentFeedback: Array<{ breath: number; technique: number }>;
}

export function testUnlocked(state: LevelState): { unlocked: boolean; missing: string[] } {
  const missing: string[] = [];
  const done = new Set(state.completedSlugs);
  const left = state.levelSlugs.filter((s) => !done.has(s)).length;
  if (left > 0) missing.push(`${left} sessão(ões) do nível por completar`);
  if (state.levelXp < LEVEL_XP_TARGET[state.level]) {
    missing.push(`${LEVEL_XP_TARGET[state.level] - state.levelXp} XP para a meta do nível`);
  }
  const window = state.recentFeedback.slice(0, FEEDBACK_WINDOW);
  const avg = window.length
    ? window.reduce((sum, f) => sum + (f.breath + f.technique) / 2, 0) / window.length
    : 0;
  if (window.length < FEEDBACK_WINDOW || avg < FEEDBACK_MIN_AVERAGE) {
    missing.push(
      `média de fôlego e técnica ${FEEDBACK_MIN_AVERAGE} ou mais nas últimas ${FEEDBACK_WINDOW} sessões`,
    );
  }
  return { unlocked: missing.length === 0, missing };
}

/** Fração mínima de rounds (corda + shadow) feitos para a sessão com round pulado contar como feita na trilha. */
export const TRACK_DONE_MIN_ROUNDS = 0.75;

export interface TrackDoneInput {
  /** "Completei todos" já valendo (sem dor que parou e sem round pulado). */
  completedAll: boolean;
  /** Encerrou antes do fim (ou parou por dor): nunca conta. */
  partial: boolean;
  skippedRounds: number;
  plannedRounds: number;
}

/**
 * Sessão feita na trilha: completa, ou com rounds pulados mas pelo menos 75%
 * dos rounds de corda + shadow feitos, sem encerrar antes. O XP entra de todo jeito.
 */
export function trackDone(r: TrackDoneInput): boolean {
  if (r.partial) return false;
  if (r.completedAll) return true;
  if (r.skippedRounds <= 0 || r.plannedRounds <= 0) return false;
  const done = Math.max(0, r.plannedRounds - r.skippedRounds);
  return done / r.plannedRounds >= TRACK_DONE_MIN_ROUNDS - 1e-9;
}

export interface TestResult {
  completedAll: boolean;
  pain: boolean;
  technique: number;
  breath: number;
}

export function testPassed(r: TestResult): boolean {
  return (
    r.completedAll && !r.pain && r.technique >= TEST_MIN_TECHNIQUE && r.breath >= TEST_MIN_BREATH
  );
}

/** Próximo nível; o Avançado é o último (a trilha fica livre para repetir). O nível nunca desce sozinho. */
export function nextLevel(level: PunchupLevel): PunchupLevel | null {
  const i = LEVELS.indexOf(level);
  return i >= 0 && i < LEVELS.length - 1 ? LEVELS[i + 1] : null;
}

/** Meta semanal de boxe (separada da meta de força): academia + PunchUp. */
export const DEFAULT_WEEKLY_BOXING_TARGET = 3;
