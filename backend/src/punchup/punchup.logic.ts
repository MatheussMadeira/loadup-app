import { saoPauloDayKey } from '../common/utils/timezone.util';
import { saoPauloWeekStart, weekStreak } from '../progression/week-streak';
import {
  ACHIEVEMENTS,
  BlockItem,
  Cadence,
  CADENCE_BY_LEVEL,
  CADENCE_MAX_SEC,
  CADENCE_MIN_SEC,
  comboTags,
  ComboTag,
  DEFENSE_DRILLS,
  DefenseDrill,
  FOOTWORK_DRILLS,
  FootworkDrill,
  LIBRARY_COMBOS,
  LibraryCombo,
  ROUND_THEMES,
  estimateBlocks,
  GLOSSARY,
  GlossaryEntry,
  gymXpRaw,
  GYM_DAILY_CAP_XP,
  LevelState,
  LEVELS,
  PunchupLevel,
  PunchupSessionContent,
  PUNCHUP_SESSIONS,
  RoundTemplate,
  ROUND_TEMPLATES,
  SessionBlock,
  shortBlocks,
  TemplateLookup,
} from './content';

/**
 * Regras do PunchUp (fase P1) como funções puras: conteúdo com os ajustes
 * do usuário, validação do que o treinador edita, avisos do "Antes do
 * treino", XP, conquistas e nível. O PunchupService lê o banco e chama aqui.
 */

// ─────────── Conteúdo com ajustes ───────────

export interface TemplateOverride {
  templateId: string;
  name: string;
  segments: RoundTemplate['segments'];
  restBetweenRoundsSec: number;
  note?: string;
  updatedBy?: { via: 'app' | 'claude'; at: Date };
}

export interface SessionOverride {
  slug: string;
  title?: string;
  theme?: string;
  blocks?: unknown[];
  short?: PunchupSessionContent['short'];
  coachNote?: { text: string; author: 'coach'; via: 'app' | 'claude'; createdAt: Date };
  updatedBy?: { via: 'app' | 'claude'; at: Date };
}

export interface ResolvedTemplate extends RoundTemplate {
  custom: boolean;
  updatedBy: { via: 'app' | 'claude'; at: Date } | null;
}

export function mergeTemplates(overrides: TemplateOverride[]): ResolvedTemplate[] {
  const byId = new Map<string, ResolvedTemplate>(
    ROUND_TEMPLATES.map((t) => [t.id, { ...t, custom: false, updatedBy: null }] as const),
  );
  for (const o of overrides) {
    byId.set(o.templateId, {
      id: o.templateId,
      name: o.name,
      segments: o.segments,
      restBetweenRoundsSec: o.restBetweenRoundsSec,
      ...(o.note && { note: o.note }),
      custom: true,
      updatedBy: o.updatedBy ?? null,
    });
  }
  return [...byId.values()];
}

export function lookupFor(templates: RoundTemplate[]): TemplateLookup {
  const byId = new Map(templates.map((t) => [t.id, t] as const));
  return (id) => {
    const t = byId.get(id);
    if (!t) throw new Error(`Modelo de round inexistente: ${id}`);
    return t;
  };
}

export interface ResolvedSession extends PunchupSessionContent {
  /** Nota do treinador: a do conteúdo base, ou a que ele deixou pelo Claude. */
  coachNoteBy: { via: 'app' | 'claude'; createdAt: Date } | null;
  edited: { via: 'app' | 'claude'; at: Date } | null;
}

export function mergeSessions(overrides: SessionOverride[]): ResolvedSession[] {
  const bySlug = new Map(overrides.map((o) => [o.slug, o] as const));
  return PUNCHUP_SESSIONS.map((base) => {
    const o = bySlug.get(base.slug);
    if (!o) return { ...base, coachNoteBy: null, edited: null };
    return {
      ...base,
      ...(o.title && { title: o.title }),
      ...(o.theme && { theme: o.theme }),
      ...(o.blocks && { blocks: o.blocks as SessionBlock[] }),
      ...(o.short && { short: o.short }),
      coachNote: o.coachNote?.text ?? base.coachNote,
      coachNoteBy: o.coachNote ? { via: o.coachNote.via, createdAt: o.coachNote.createdAt } : null,
      edited: o.updatedBy ?? null,
    };
  });
}

export function mergeGlossary(
  videos: Map<string, string> | Record<string, string> | undefined,
): GlossaryEntry[] {
  const get = (id: string) =>
    videos instanceof Map ? videos.get(id) : (videos as Record<string, string> | undefined)?.[id];
  return GLOSSARY.map((g) => ({ ...g, videoUrl: get(g.id) ?? g.videoUrl }));
}

/** Só links do YouTube: youtube.com (com subdomínio) e youtu.be, em https. */
export function isYoutubeUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  const host = url.hostname.toLowerCase();
  return host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com');
}

// ─────────── Versão curta e equipamento ───────────

export interface ResolveOptions {
  short?: boolean;
  /** Equipamento disponível ([] = nada). */
  equipment?: string[];
}

/**
 * Blocos da sessão como vão ser feitos: versão curta (sem circuito) e
 * equipamento. Com halter, os itens com `withDumbbell` trocam; sem corda,
 * os rounds de corda viram "corda imaginária" (mesmo ritmo, sem a corda).
 */
export function resolveBlocks(
  session: PunchupSessionContent,
  options: ResolveOptions = {},
): SessionBlock[] {
  const equipment = options.equipment ?? ['rope'];
  const dumbbell = equipment.includes('dumbbell');
  const rope = equipment.includes('rope');
  const blocks = options.short ? shortBlocks(session) : session.blocks;
  return blocks.map((block) => {
    const items = block.items?.map((item): BlockItem => {
      if (!dumbbell || !item.withDumbbell) {
        const rest: BlockItem = { ...item };
        delete rest.withDumbbell;
        return rest;
      }
      return { ...item.withDumbbell };
    });
    const out: SessionBlock = { ...block, ...(items && { items }) };
    if (block.kind === 'rope' && !rope) {
      out.title = `${block.title} (corda imaginária)`;
      out.note =
        'Sem corda: o mesmo ritmo com a "corda imaginária"; o duplo vira joelho alto rápido.';
    }
    return out;
  });
}

// ─────────── Validação do que o treinador edita ───────────

const DEFENSE_TOKENS = new Set(
  GLOSSARY.filter((g) => g.kind === 'defense' && g.token).map((g) => g.token as string),
);
const EXERCISE_IDS = new Set(GLOSSARY.filter((g) => g.kind === 'exercise').map((g) => g.id));
const SEGMENT_TYPES = new Set([
  'free',
  'combo',
  'footwork',
  'defense',
  'burst',
  'rest',
  'instruction',
  'lead',
  'rear',
]);
const SEGMENT_TYPE_LIST = [...SEGMENT_TYPES].join(', ');

/** Campos opcionais do segmento (P5): instrução, voz, lembrete, combos curtos, cadência e equipamento. */
function segmentExtraErrors(s: Record<string, unknown>, p: string): string[] {
  const errors: string[] = [];
  const optText = (k: string, max: number) => {
    if (s[k] !== undefined && !(typeof s[k] === 'string' && s[k].trim() && s[k].length <= max))
      errors.push(`${p}.${k}: texto de até ${max}`);
  };
  optText('text', 60);
  optText('detail', 200);
  optText('speech', 40);
  optText('withoutText', 60);
  if (s.type === 'instruction' && (typeof s.text !== 'string' || !s.text.trim()))
    errors.push(`${p}.text: a instrução que aparece na tela`);
  if (s.reminder !== undefined) {
    const r = (s.reminder ?? {}) as Record<string, unknown>;
    const ok =
      typeof r.speech === 'string' &&
      !!r.speech.trim() &&
      r.speech.length <= 40 &&
      Number.isInteger(r.everySec) &&
      (r.everySec as number) >= 10 &&
      (r.everySec as number) <= 120;
    if (!ok) errors.push(`${p}.reminder: { speech: até 40, everySec: 10 a 120 }`);
  }
  if (
    s.maxActions !== undefined &&
    !(
      Number.isInteger(s.maxActions) &&
      (s.maxActions as number) >= 1 &&
      (s.maxActions as number) <= 6
    )
  )
    errors.push(`${p}.maxActions: inteiro de 1 a 6`);
  if (s.cadence !== undefined) {
    const c = (s.cadence ?? {}) as Record<string, unknown>;
    errors.push(...cadenceErrors(c.minSec, c.maxSec).map((e) => `${p}.${e}`));
  }
  if (s.equipment !== undefined && s.equipment !== 'dumbbell')
    errors.push(`${p}.equipment: dumbbell`);
  if (s.punchesOnly !== undefined && typeof s.punchesOnly !== 'boolean')
    errors.push(`${p}.punchesOnly: true ou false`);
  return errors;
}

/** Só os campos conhecidos do segmento (o que vai para o banco). */
export function cleanSegment(s: Record<string, unknown>) {
  const keys = [
    'text',
    'detail',
    'speech',
    'reminder',
    'maxActions',
    'punchesOnly',
    'cadence',
    'equipment',
    'withoutText',
  ] as const;
  const out: Record<string, unknown> = {
    type: s.type,
    durationSec: s.durationSec,
    intensity: s.intensity,
  };
  if (Array.isArray(s.combos) && s.combos.length) out.combos = s.combos;
  for (const k of keys) {
    const v = s[k];
    if (v === undefined || v === null || v === '') continue;
    if (k === 'reminder') {
      const r = v as { speech: string; everySec: number };
      out.reminder = { speech: r.speech.trim(), everySec: r.everySec };
    } else if (k === 'cadence') {
      const c = v as { minSec: number; maxSec: number };
      out.cadence = { minSec: c.minSec, maxSec: c.maxSec };
    } else out[k] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}
const BLOCK_KINDS = new Set(['warmup', 'rope', 'shadow', 'circuit', 'cooldown']);

/** Golpe 1–6 (ou além do 6, se o treinador definiu), com "b" de corpo; ou defesa por nome. */
export function comboTokenValid(raw: string, extraNumbers: readonly number[] = []): boolean {
  const token = raw.trim().toLowerCase();
  if (DEFENSE_TOKENS.has(token)) return true;
  const m = /^(\d{1,2})(b?)$/.exec(token);
  if (!m) return false;
  const n = Number(m[1]);
  return (n >= 1 && n <= 6) || extraNumbers.includes(n);
}

export function comboErrors(
  combos: unknown,
  extraNumbers: readonly number[],
  path: string,
): string[] {
  if (combos === undefined) return [];
  if (!Array.isArray(combos) || combos.length > 12) return [`${path}: lista de até 12 combos`];
  const errors: string[] = [];
  combos.forEach((combo, i) => {
    if (typeof combo !== 'string' || !combo.trim() || combo.length > 60) {
      errors.push(`${path}[${i}]: combo inválido`);
      return;
    }
    const bad = combo.split('-').filter((t) => !comboTokenValid(t, extraNumbers));
    if (bad.length) errors.push(`${path}[${i}]: golpe ou defesa desconhecido (${bad.join(', ')})`);
  });
  return errors;
}

export function templateErrors(
  t: { segments?: unknown; restBetweenRoundsSec?: unknown },
  extraNumbers: readonly number[] = [],
): string[] {
  const errors: string[] = [];
  const segments = t.segments;
  if (!Array.isArray(segments) || !segments.length || segments.length > 30) {
    return ['segments: de 1 a 30 segmentos'];
  }
  let total = 0;
  segments.forEach((raw, i) => {
    const s = (raw ?? {}) as Record<string, unknown>;
    const p = `segments[${i}]`;
    if (!SEGMENT_TYPES.has(String(s.type))) errors.push(`${p}.type: ${SEGMENT_TYPE_LIST}`);
    const d = s.durationSec;
    if (typeof d !== 'number' || !Number.isInteger(d) || d < 5 || d > 600)
      errors.push(`${p}.durationSec: inteiro de 5 a 600`);
    else total += d;
    if (![1, 2, 3].includes(s.intensity as number)) errors.push(`${p}.intensity: 1, 2 ou 3`);
    errors.push(...comboErrors(s.combos, extraNumbers, `${p}.combos`));
    errors.push(...segmentExtraErrors(s, p));
  });
  if (total > 600) errors.push('o round passa de 10 min');
  const rest = t.restBetweenRoundsSec;
  if (typeof rest !== 'number' || !Number.isInteger(rest) || rest < 0 || rest > 600) {
    errors.push('restBetweenRoundsSec: inteiro de 0 a 600');
  }
  return errors;
}

/**
 * Blocos de uma sessão editada: aquecimento primeiro e desaquecimento por
 * último (regra do SPEC), rounds com modelo existente, itens do glossário.
 */
export function sessionBlockErrors(
  blocks: unknown,
  templateIds: ReadonlySet<string>,
  extraNumbers: readonly number[] = [],
): string[] {
  if (!Array.isArray(blocks) || blocks.length < 2 || blocks.length > 10)
    return ['blocks: de 2 a 10 blocos'];
  const errors: string[] = [];
  const kinds = blocks.map((b) => (b as { kind?: string })?.kind);
  if (kinds[0] !== 'warmup') errors.push('o aquecimento é sempre o primeiro bloco');
  if (kinds[kinds.length - 1] !== 'cooldown')
    errors.push('o desaquecimento é sempre o último bloco');
  blocks.forEach((raw, i) => {
    const b = (raw ?? {}) as Record<string, unknown>;
    const p = `blocks[${i}]`;
    if (!BLOCK_KINDS.has(String(b.kind))) {
      errors.push(`${p}.kind: warmup, rope, shadow, circuit ou cooldown`);
      return;
    }
    if (typeof b.title !== 'string' || !b.title.trim() || b.title.length > 60)
      errors.push(`${p}.title: obrigatório (até 60)`);
    if (b.kind === 'rope' || b.kind === 'shadow') {
      const rounds = b.rounds;
      if (!Array.isArray(rounds) || !rounds.length || rounds.length > 12) {
        errors.push(`${p}.rounds: de 1 a 12 rounds`);
        return;
      }
      rounds.forEach((r, j) => {
        const round = (r ?? {}) as Record<string, unknown>;
        const rp = `${p}.rounds[${j}]`;
        if (typeof round.title !== 'string' || !round.title.trim())
          errors.push(`${rp}.title: obrigatório`);
        if (typeof round.cues !== 'string') errors.push(`${rp}.cues: texto`);
        if (!templateIds.has(String(round.templateId)))
          errors.push(`${rp}.templateId: modelo inexistente (${String(round.templateId)})`);
        errors.push(...comboErrors(round.combos, extraNumbers, `${rp}.combos`));
      });
    } else {
      const items = b.items;
      if (!Array.isArray(items) || !items.length || items.length > 20) {
        errors.push(`${p}.items: de 1 a 20 itens`);
        return;
      }
      items.forEach((it, j) => {
        const item = (it ?? {}) as Record<string, unknown>;
        const ip = `${p}.items[${j}]`;
        if (!EXERCISE_IDS.has(String(item.exerciseId)))
          errors.push(`${ip}.exerciseId: exercício fora do glossário`);
        if (typeof item.target !== 'string' || !item.target.trim())
          errors.push(`${ip}.target: obrigatório ("8", "6/lado", "20 s")`);
        const wd = item.withDumbbell as Record<string, unknown> | undefined;
        if (wd && !EXERCISE_IDS.has(String(wd.exerciseId)))
          errors.push(`${ip}.withDumbbell.exerciseId: exercício fora do glossário`);
      });
      if (b.kind === 'circuit') {
        const laps = b.laps ?? 1;
        if (typeof laps !== 'number' || !Number.isInteger(laps) || laps < 1 || laps > 6)
          errors.push(`${p}.laps: de 1 a 6`);
      }
    }
  });
  return errors;
}

export function shortErrors(short: unknown, blocks: SessionBlock[]): string[] {
  const s = (short ?? {}) as Record<string, unknown>;
  const rope = blocks.find((b) => b.kind === 'rope')?.rounds?.length ?? 0;
  const shadow = blocks.find((b) => b.kind === 'shadow')?.rounds?.length ?? 0;
  const errors: string[] = [];
  if (
    typeof s.ropeRounds !== 'number' ||
    !Number.isInteger(s.ropeRounds) ||
    s.ropeRounds < 0 ||
    s.ropeRounds > rope
  ) {
    errors.push(`short.ropeRounds: de 0 a ${rope}`);
  }
  const idx = s.shadowRoundIndexes;
  if (
    !Array.isArray(idx) ||
    !idx.length ||
    idx.some((i) => typeof i !== 'number' || !Number.isInteger(i) || i < 0 || i >= shadow) ||
    new Set(idx).size !== idx.length
  ) {
    errors.push(`short.shadowRoundIndexes: índices distintos de 0 a ${shadow - 1}`);
  }
  return errors;
}

// ─────────── Avisos do "Antes do treino" ───────────

export interface PunchupWarning {
  code: 'boxing_days_over_4' | 'heavy_legs_tomorrow' | 'punchup_twice_today';
  message: string;
}

/** Mais que isso de dias de boxe na semana (academia + PunchUp) gera aviso. */
export const MAX_BOXING_DAYS_PER_WEEK = 4;

export interface WarningInput {
  level: PunchupLevel;
  short: boolean;
  /** Dias de boxe da semana (seg–dom), sem contar hoje. */
  boxingDaysThisWeekBeforeToday: number;
  /** Sessões do PunchUp já feitas (ou começadas) hoje, sem contar a atual. */
  punchupSessionsToday: number;
  /** O próximo treino de musculação, se for de perna pesada. */
  heavyLegsNext: { name: string; when: 'tomorrow' | 'next' } | null;
}

/**
 * Os três avisos pedidos na aprovação da P0. Nenhum trava: o app sugere a
 * versão curta quando algum se aplica (suggestShort).
 */
export function punchupWarnings(input: WarningInput): {
  warnings: PunchupWarning[];
  suggestShort: boolean;
} {
  const warnings: PunchupWarning[] = [];
  const days = input.boxingDaysThisWeekBeforeToday + 1;
  if (days > MAX_BOXING_DAYS_PER_WEEK) {
    warnings.push({
      code: 'boxing_days_over_4',
      message: `Hoje seria o ${days}º dia de boxe na semana (academia + PunchUp). Mais de ${MAX_BOXING_DAYS_PER_WEEK} atrapalha a recuperação: o PunchUp substitui um boxe perdido, não entra a mais.`,
    });
  }
  const heavySession =
    input.level === 'advanced' || (input.level === 'intermediate' && !input.short);
  if (heavySession && input.heavyLegsNext) {
    const when = input.heavyLegsNext.when === 'tomorrow' ? 'Amanhã é' : 'O próximo treino é';
    warnings.push({
      code: 'heavy_legs_tomorrow',
      message: `${when} ${input.heavyLegsNext.name}, de perna pesada. Sessão longa na véspera cansa as pernas para o agachamento.`,
    });
  }
  if (input.punchupSessionsToday > 0) {
    warnings.push({
      code: 'punchup_twice_today',
      message:
        'Você já fez uma sessão do PunchUp hoje. A segunda no mesmo dia, só na versão curta.',
    });
  }
  const suggestShort = warnings.length > 0 && !input.short;
  return { warnings, suggestShort };
}

const LEG_GROUPS = new Set([
  'perna',
  'pernas',
  'gluteo',
  'gluteos',
  'quadriceps',
  'posterior',
  'posteriores',
]);
const normalize = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** Treino de perna pesada: algum exercício principal (isMain) de perna ou glúteo. */
export function isHeavyLegWorkout(
  exercises: Array<{ isMain?: boolean | null; muscleGroup?: string | null }>,
): boolean {
  return exercises.some((e) => e.isMain && LEG_GROUPS.has(normalize(e.muscleGroup ?? '')));
}

// ─────────── XP ───────────

export interface GymDay {
  date: Date;
  sources?: readonly string[] | null;
  gym?: { durationMin?: number | null; moreIntense?: boolean | null } | null;
}

/** XP do boxe na academia de um dia (um registro por dia, já no limite diário). 0 se o dia é só PunchUp. */
export function gymDayXp(day: GymDay): number {
  const gym = !day.sources?.length || day.sources.includes('gym');
  if (!gym) return 0;
  return Math.min(
    GYM_DAILY_CAP_XP,
    gymXpRaw({ durationMin: day.gym?.durationMin, moreIntense: day.gym?.moreIntense ?? false }),
  );
}

export interface DoneSession {
  slug: string;
  level: PunchupLevel;
  isTest: boolean;
  short: boolean;
  completedAt: Date;
  date: Date;
  shadowRoundsDone: number;
  xp: { total: number } | null;
  feedback: { completedAll: boolean; breath: number; technique: number } | null;
  testPassed: boolean | null;
  /** Feita na trilha (≥ 75% dos rounds, sem encerrar antes); null em sessão antiga. */
  trackDone?: boolean | null;
}

/** Conta como sessão feita na trilha (e para liberar a prova). A prova nunca conta. */
export function countsOnTrack(
  s: Pick<DoneSession, 'isTest' | 'feedback'> & { trackDone?: boolean | null },
): boolean {
  if (s.isTest) return false;
  return s.trackDone ?? !!s.feedback?.completedAll;
}

export function xpTotals(sessions: DoneSession[], gymDays: GymDay[], levelStartedAt: Date) {
  const levelDay = saoPauloDayKey(levelStartedAt);
  let total = 0;
  let level = 0;
  for (const s of sessions) {
    const xp = s.xp?.total ?? 0;
    total += xp;
    if (s.completedAt >= levelStartedAt) level += xp;
  }
  for (const d of gymDays) {
    const xp = gymDayXp(d);
    total += xp;
    if (saoPauloDayKey(d.date) >= levelDay) level += xp;
  }
  return { totalXp: total, levelXp: level };
}

export function levelStateOf(
  level: PunchupLevel,
  sessions: DoneSession[],
  levelXp: number,
  levelSlugs: string[],
): LevelState {
  const ofLevel = sessions
    .filter((s) => s.level === level && s.feedback)
    .sort((a, b) => b.completedAt.getTime() - a.completedAt.getTime());
  return {
    level,
    levelXp,
    completedSlugs: [...new Set(ofLevel.filter((s) => countsOnTrack(s)).map((s) => s.slug))],
    levelSlugs,
    recentFeedback: ofLevel.map((s) => ({
      breath: s.feedback!.breath,
      technique: s.feedback!.technique,
    })),
  };
}

// ─────────── Conquistas ───────────

export interface AchievementStats {
  sessions: number;
  shadowRounds: number;
  shortSessions: number;
  /** Maior sequência de sessões completas seguidas (feedback "completei todos"). */
  fullInRow: number;
  testsPassed: number;
  levelsCompleted: PunchupLevel[];
  gymLogs: number;
  /** Maior soma de minutos na academia num mês (SP). */
  gymMinutesBestMonth: number;
  /** Maior sequência de semanas seguidas com boxe (academia ou PunchUp). */
  longestWeekStreak: number;
}

export function achievementStats(
  sessions: DoneSession[],
  gymDays: GymDay[],
  testsPassedLevels: PunchupLevel[],
  now = new Date(),
): AchievementStats {
  const ordered = [...sessions].sort((a, b) => a.completedAt.getTime() - b.completedAt.getTime());
  let run = 0;
  let fullInRow = 0;
  for (const s of ordered) {
    run = s.feedback?.completedAll && !s.short ? run + 1 : 0;
    fullInRow = Math.max(fullInRow, run);
  }
  const gym = gymDays.filter((d) => !d.sources?.length || d.sources.includes('gym'));
  const months = new Map<string, number>();
  for (const d of gym) {
    const key = saoPauloDayKey(d.date).slice(0, 7);
    months.set(key, (months.get(key) ?? 0) + (d.gym?.durationMin ?? 0));
  }
  const boxingDates = [...gymDays.map((d) => d.date), ...sessions.map((s) => s.date)];
  return {
    sessions: sessions.length,
    shadowRounds: sessions.reduce((n, s) => n + s.shadowRoundsDone, 0),
    shortSessions: sessions.filter((s) => s.short).length,
    fullInRow,
    testsPassed: sessions.filter((s) => s.testPassed).length,
    levelsCompleted: LEVELS.filter((l) => testsPassedLevels.includes(l)),
    gymLogs: gym.length,
    gymMinutesBestMonth: Math.max(0, ...months.values()),
    longestWeekStreak: weekStreak(boxingDates, now).longestWeeks,
  };
}

/** Progresso de cada conquista: atual / meta. */
export function achievementProgress(stats: AchievementStats) {
  return ACHIEVEMENTS.map((a) => {
    const r = a.rule;
    const [current, target] = (() => {
      switch (r.type) {
        case 'weekStreak':
          return [stats.longestWeekStreak, r.weeks];
        case 'shadowRounds':
          return [stats.shadowRounds, r.total];
        case 'sessions':
          return [stats.sessions, r.total];
        case 'levelCompleted':
          return [stats.levelsCompleted.includes(r.level) ? 1 : 0, 1];
        case 'testPassed':
          return [stats.testsPassed, r.total];
        case 'gymLogs':
          return [stats.gymLogs, r.total];
        case 'gymMinutesMonth':
          return [stats.gymMinutesBestMonth, r.minutes];
        case 'fullSessionsInRow':
          return [stats.fullInRow, r.total];
        case 'shortSessions':
          return [stats.shortSessions, r.total];
      }
    })();
    return { id: a.id, current: Math.min(current, target), target, done: current >= target };
  });
}

// ─────────── Semana de boxe ───────────

/** Dias de boxe distintos na semana de `day` (seg–dom, SP), sem contar `day`. */
export function boxingDaysInWeekBefore(dates: Date[], day: Date): number {
  const week = saoPauloWeekStart(day);
  const today = saoPauloDayKey(day);
  const keys = new Set(
    dates
      .filter((d) => saoPauloWeekStart(d) === week)
      .map(saoPauloDayKey)
      .filter((k) => k !== today),
  );
  return keys.size;
}

/** Tempo de trabalho planejado (teto do que o motor do round pode mandar, com folga). */
export function plannedWorkSec(blocks: SessionBlock[], lookup: TemplateLookup): number {
  return estimateBlocks(blocks, lookup).workSec;
}

// ─────────── Biblioteca (P4) ───────────

export type LibraryKind = 'combo' | 'drill' | 'defense';

export interface LibraryOverride {
  kind: LibraryKind;
  itemId: string;
  data: Record<string, unknown>;
  active: boolean;
  custom: boolean;
  updatedBy?: { via: 'app' | 'claude'; at: Date };
}

interface LibraryMeta {
  active: boolean;
  custom: boolean;
  updatedBy: { via: 'app' | 'claude'; at: Date } | null;
}
export type ResolvedCombo = LibraryCombo & LibraryMeta & { tags: ComboTag[] };
export type ResolvedDrill = FootworkDrill & LibraryMeta;
export type ResolvedDefense = DefenseDrill & LibraryMeta & { tags: ComboTag[] };

export interface ResolvedLibrary {
  combos: ResolvedCombo[];
  drills: ResolvedDrill[];
  defenses: ResolvedDefense[];
  themes: typeof ROUND_THEMES;
}

/** Campos que o treinador pode mudar em cada tipo (o resto vem do conteúdo base). */
const EDITABLE: Record<LibraryKind, readonly string[]> = {
  combo: ['level', 'combo', 'note', 'videoSearch', 'source'],
  drill: ['level', 'name', 'speech', 'description', 'cues', 'videoSearch', 'source'],
  defense: ['level', 'name', 'against', 'counter', 'description', 'videoSearch', 'source'],
};

export const libraryIdPrefix: Record<LibraryKind, string> = {
  combo: 'c-',
  drill: 'fw-',
  defense: 'dc-',
};

function pick(data: Record<string, unknown>, kind: LibraryKind) {
  const out: Record<string, unknown> = {};
  for (const key of EDITABLE[kind]) if (data[key] !== undefined) out[key] = data[key];
  return out;
}

/**
 * Biblioteca com os ajustes do usuário: edições por cima do item base, itens
 * novos do treinador e itens desativados (ficam na lista com active false;
 * o app não sorteia). Vídeos vêm do mesmo mapa do glossário.
 */
export function mergeLibrary(
  overrides: LibraryOverride[],
  videos?: Map<string, string> | Record<string, string>,
): ResolvedLibrary {
  const video = (id: string, fallback: string) =>
    (videos instanceof Map ? videos.get(id) : videos?.[id]) ?? fallback;
  function merge<T extends { id: string; videoUrl: string }>(kind: LibraryKind, base: T[]) {
    const own = overrides.filter((o) => o.kind === kind);
    const byId = new Map(own.map((o) => [o.itemId, o] as const));
    const out: Array<T & LibraryMeta> = base.map((item) => {
      const o = byId.get(item.id);
      return {
        ...item,
        ...(o ? pick(o.data, kind) : {}),
        videoUrl: video(item.id, item.videoUrl),
        active: o ? o.active : true,
        custom: false,
        updatedBy: o?.updatedBy ?? null,
      } as T & LibraryMeta;
    });
    const baseIds = new Set(base.map((b) => b.id));
    for (const o of own) {
      if (baseIds.has(o.itemId) || !o.custom) continue;
      out.push({
        videoSearch: '',
        ...pick(o.data, kind),
        id: o.itemId,
        videoUrl: video(o.itemId, ''),
        active: o.active,
        custom: true,
        updatedBy: o.updatedBy ?? null,
      } as unknown as T & LibraryMeta);
    }
    return out;
  }
  return {
    combos: merge<LibraryCombo>('combo', LIBRARY_COMBOS).map((c) => ({
      ...c,
      tags: comboTags(c.combo),
    })),
    drills: merge<FootworkDrill>('drill', FOOTWORK_DRILLS),
    defenses: merge<DefenseDrill>('defense', DEFENSE_DRILLS).map((d) => ({
      ...d,
      tags: comboTags(d.counter),
    })),
    themes: ROUND_THEMES,
  };
}

const LEVEL_SET = new Set<string>(LEVELS);
const text = (v: unknown, max: number) => typeof v === 'string' && !!v.trim() && v.length <= max;

/**
 * Item da biblioteca como o treinador mandou. complete = item novo (todos os
 * campos obrigatórios); sem complete, só valida os campos presentes.
 */
export function libraryItemErrors(
  kind: LibraryKind,
  data: Record<string, unknown>,
  complete: boolean,
  extraNumbers: readonly number[] = [],
): string[] {
  const errors: string[] = [];
  const has = (k: string) => data[k] !== undefined;
  const need = (k: string) => complete || has(k);
  if (need('level') && !LEVEL_SET.has(String(data.level)))
    errors.push('level: beginner, intermediate ou advanced');
  if (has('videoSearch') && !text(data.videoSearch, 120)) errors.push('videoSearch: até 120');
  if (has('source') && data.source !== 'treinador' && data.source !== null)
    errors.push('source: "treinador" (peso maior no sorteio) ou null');
  if (kind === 'combo') {
    if (need('combo')) errors.push(...comboErrors([data.combo], extraNumbers, 'combo'));
    if (has('note') && typeof data.note !== 'string') errors.push('note: texto');
  }
  if (kind === 'drill') {
    if (need('name') && !text(data.name, 40)) errors.push('name: obrigatório (até 40)');
    if (need('speech') && !text(data.speech, 30))
      errors.push('speech: o que a voz fala, curto (até 30)');
    if (need('description') && !text(data.description, 300))
      errors.push('description: obrigatório (até 300)');
    if (
      has('cues') &&
      (!Array.isArray(data.cues) || data.cues.length > 5 || data.cues.some((c) => !text(c, 120)))
    )
      errors.push('cues: até 5 frases curtas');
  }
  if (kind === 'defense') {
    if (need('name') && !text(data.name, 40)) errors.push('name: obrigatório (até 40)');
    if (need('against') && !text(data.against, 40)) errors.push('against: golpe evitado (até 40)');
    if (need('description') && !text(data.description, 300))
      errors.push('description: obrigatório (até 300)');
    if (need('counter')) {
      errors.push(...comboErrors([data.counter], extraNumbers, 'counter'));
      const first = String(data.counter ?? '')
        .split('-')[0]
        ?.trim()
        .toLowerCase();
      if (first && !DEFENSE_TOKENS.has(first))
        errors.push('counter: comece pela defesa (ex.: "sl-2", "roll-3-2")');
    }
  }
  return errors;
}

/** Combos em minúsculas ("SL-2" → "sl-2"), sem espaços. */
export const normalizeCombo = (combo: string) =>
  combo
    .split('-')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)
    .join('-');

// ─────────── Cadência (P4) ───────────

export function cadenceErrors(minSec: unknown, maxSec: unknown): string[] {
  const ok = (v: unknown) =>
    typeof v === 'number' && Number.isInteger(v) && v >= CADENCE_MIN_SEC && v <= CADENCE_MAX_SEC;
  if (!ok(minSec) || !ok(maxSec))
    return [`cadência: inteiros de ${CADENCE_MIN_SEC} a ${CADENCE_MAX_SEC} s`];
  if ((minSec as number) > (maxSec as number)) return ['cadência: o mínimo passa do máximo'];
  return [];
}

/** Cadência por nível: a do treinador, se ele ajustou; senão, a padrão. */
export function cadenceByLevel(
  coach: Partial<Record<PunchupLevel, Cadence>> | undefined,
): Record<PunchupLevel, Cadence> {
  return Object.fromEntries(LEVELS.map((l) => [l, coach?.[l] ?? CADENCE_BY_LEVEL[l]])) as Record<
    PunchupLevel,
    Cadence
  >;
}

// ─────────── Compatibilidade com o app da P2 ───────────

const LEGACY_SEGMENT: Record<string, string> = {
  footwork: 'free',
  defense: 'combo',
  instruction: 'free',
  lead: 'free',
  rear: 'free',
};

/**
 * O app da P2 só conhece free/combo/burst/rest. Até ele ser atualizado, o
 * conteúdo sai com footwork → free e defense → combo (mesmo tempo e
 * intensidade). Apps da P4 pedem a versão 2 e recebem os tipos novos.
 */
export function legacyTemplates<T extends { segments: Array<{ type: string }> }>(
  templates: T[],
): T[] {
  return templates.map((t) => ({
    ...t,
    segments: t.segments.map((s) =>
      LEGACY_SEGMENT[s.type] ? { ...s, type: LEGACY_SEGMENT[s.type] } : s,
    ),
  }));
}
