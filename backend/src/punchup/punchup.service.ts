import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { toObjectId } from '../common/utils/object-id.util';
import {
  addSaoPauloDays,
  getDayOfWeek,
  getSaoPauloStartOfDayUtc,
  parseSaoPauloDay,
  saoPauloDayKey,
} from '../common/utils/timezone.util';
import { Activity, ActivityDocument, GymBoxingKind, GymProgress } from '../program/activity.schema';
import { ProgramService } from '../program/program.service';
import {
  TrainingSheet,
  TrainingSheetDocument,
} from '../training-sheet/schemas/training-sheet.schema';
import { saoPauloWeekStart } from '../progression/week-streak';
import { workoutLabel } from '../workouts/workout.schema';
import {
  ACHIEVEMENTS,
  estimateBlocks,
  LEVEL_LABEL,
  LEVEL_XP_TARGET,
  nextLevel,
  PunchupLevel,
  sessionXp,
  SESSION_BASE_XP,
  SHORT_BASE_FACTOR,
  PARTIAL_BASE_FACTOR,
  TEST_PASSED_BONUS_XP,
  testPassed as testPassedRule,
  trackDone as trackDoneRule,
  testUnlocked,
  XP_PER_WORK_MINUTE,
  DEFAULT_WEEKLY_BOXING_TARGET,
  LEVELS,
  shortBlocks,
  itemSeconds,
  LEGACY_ROUND_TEMPLATES,
  legacyBlocks,
  withoutReplaced,
} from './content';
import {
  achievementProgress,
  achievementStats,
  boxingDaysInWeekBefore,
  cadenceByLevel,
  cadenceErrors,
  cleanSegment,
  DoneSession,
  legacyTemplates,
  LibraryKind,
  libraryIdPrefix,
  libraryItemErrors,
  mergeLibrary,
  normalizeCombo,
  gymDayXp,
  isHeavyLegWorkout,
  isYoutubeUrl,
  countsOnTrack,
  levelStateOf,
  lookupFor,
  mergeGlossary,
  mergeSessions,
  mergeTemplates,
  punchupWarnings,
  ResolvedSession,
  resolveBlocks,
  sessionBlockErrors,
  shortErrors,
  templateErrors,
  xpTotals,
} from './punchup.logic';
import {
  PunchupLibraryOverride,
  PunchupLibraryOverrideDocument,
  PunchupProgress,
  PunchupProgressDocument,
  PunchupRoundTemplate,
  PunchupRoundTemplateDocument,
  PunchupSession,
  PunchupSessionDocument,
  PunchupSessionOverride,
  PunchupSessionOverrideDocument,
} from './punchup.schemas';

/** Quanto tempo uma sessão feita offline ainda é aceita (igual ao modo programa). */
const MAX_OFFLINE_DAYS = 3;
/** Folga sobre o tempo de trabalho planejado (o motor mede; isto só barra valor absurdo). */
const WORK_SLACK = 1.15;

export type EditorVia = 'app' | 'claude';

export interface SessionChoice {
  slug: string;
  short?: boolean;
  equipment?: string[];
  date?: string;
  startedAt?: string;
}

export interface CompleteInput extends SessionChoice {
  completedAt?: string;
  workSec: number;
  durationSec: number;
  shadowRoundsDone: number;
  completedAll: boolean;
  breath: number;
  technique: number;
  effort: number;
  note?: string;
  pain?: { outcome: 'stopped' | 'discomfort'; at?: string; note?: string };
  skippedRounds?: Array<{
    blockIndex: number;
    kind: 'rope' | 'shadow';
    round: number;
    title?: string;
  }>;
  endedEarly?: boolean;
}

export interface GymBoxingInput {
  date?: string;
  durationMin?: number;
  activities?: GymBoxingKind[];
  moreIntense?: boolean;
  progress?: GymProgress | boolean | null;
  notes?: string;
}

export interface SettingsInput {
  level?: PunchupLevel;
  voice?: boolean;
  voiceEverySec?: number;
  bellVolume?: number;
  voiceRate?: number;
  stance?: 'orthodox' | 'southpaw';
  equipment?: string[];
  weeklyBoxingTarget?: number;
  onboardingDone?: boolean;
  heavyLegWorkoutIds?: string[];
  /** Cadência das chamadas (P4); os dois null = a do nível. */
  cadenceMinSec?: number | null;
  cadenceMaxSec?: number | null;
}

export interface LibraryItemInput {
  kind: LibraryKind;
  /** Sem id: item novo (o id é gerado a partir do nome ou do combo). */
  id?: string;
  data: Record<string, unknown>;
}

export interface SessionUpdateInput {
  title?: string;
  theme?: string;
  blocks?: unknown[];
  short?: { ropeRounds: number; shadowRoundIndexes: number[]; keepCircuit: false };
  coachNote?: string;
  reset?: boolean;
}

export interface TemplateInput {
  name: string;
  segments: Array<{ type: string; durationSec: number; intensity: number; combos?: string[] }>;
  restBetweenRoundsSec: number;
  note?: string;
}

const bad = (code: string, message: string) => new BadRequestException({ code, message });

/** true/false (versão antiga do campo) viram sim/não. */
/** Um registro por round (o app pode mandar repetido ao desfazer e pular de novo). */
function uniqueSkips<T extends { blockIndex: number; round: number }>(list: T[]): T[] {
  const seen = new Set<string>();
  return list.filter((r) => {
    const key = `${r.blockIndex}:${r.round}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function gymProgress(value: GymProgress | boolean | null | undefined): GymProgress | null {
  if (value === true) return 'yes';
  if (value === false) return 'no';
  return value ?? null;
}

/**
 * PunchUp (fase P1): o módulo de boxe. Conteúdo base no código com os
 * ajustes do usuário por cima, sessões feitas pela fila offline (clientId),
 * XP calculado das sessões e dos dias de boxe, conquistas e nível.
 * Rotas REST, MCP e Coach chegam aqui pela TrainingDomainService.
 */
@Injectable()
export class PunchupService {
  constructor(
    @InjectModel(PunchupProgress.name)
    private readonly progressModel: Model<PunchupProgressDocument>,
    @InjectModel(PunchupSession.name) private readonly sessionModel: Model<PunchupSessionDocument>,
    @InjectModel(PunchupRoundTemplate.name)
    private readonly templateModel: Model<PunchupRoundTemplateDocument>,
    @InjectModel(PunchupSessionOverride.name)
    private readonly overrideModel: Model<PunchupSessionOverrideDocument>,
    @InjectModel(PunchupLibraryOverride.name)
    private readonly libraryModel: Model<PunchupLibraryOverrideDocument>,
    @InjectModel(Activity.name) private readonly activityModel: Model<ActivityDocument>,
    @InjectModel(TrainingSheet.name) private readonly sheetModel: Model<TrainingSheetDocument>,
    private readonly program: ProgramService,
  ) {}

  // ─────────── Perfil ───────────

  /** O progresso do usuário; criado no primeiro acesso (nível Iniciante, contando de hoje). */
  async ensureProfile(userId: string, now = new Date()): Promise<PunchupProgressDocument> {
    const today = getSaoPauloStartOfDayUtc(now);
    return this.progressModel
      .findOneAndUpdate(
        { userId: toObjectId(userId) },
        {
          $setOnInsert: {
            userId: toObjectId(userId),
            level: 'beginner',
            levelStartedAt: now,
            startedAt: today,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      )
      .exec() as Promise<PunchupProgressDocument>;
  }

  async hasProfile(userId: string): Promise<boolean> {
    return !!(await this.progressModel.exists({ userId: toObjectId(userId) }).exec());
  }

  async updateSettings(userId: string, input: SettingsInput, now = new Date()) {
    const profile = await this.ensureProfile(userId, now);
    const set: Record<string, unknown> = {};
    for (const key of [
      'voice',
      'voiceEverySec',
      'bellVolume',
      'voiceRate',
      'stance',
      'equipment',
      'weeklyBoxingTarget',
      'onboardingDone',
    ] as const) {
      if (input[key] !== undefined) set[`settings.${key}`] = input[key];
    }
    if (input.heavyLegWorkoutIds)
      set['settings.heavyLegWorkoutIds'] = input.heavyLegWorkoutIds.map(toObjectId);
    if (input.cadenceMinSec !== undefined || input.cadenceMaxSec !== undefined) {
      const min = input.cadenceMinSec ?? null;
      const max = input.cadenceMaxSec ?? null;
      if (min !== null || max !== null) {
        const errors = cadenceErrors(min, max);
        if (errors.length) throw bad('INVALID_CADENCE', errors.join('; '));
      }
      set['settings.cadenceMinSec'] = min;
      set['settings.cadenceMaxSec'] = max;
    }
    if (input.level && input.level !== profile.level) {
      set.level = input.level;
      set.levelStartedAt = now;
    }
    if (Object.keys(set).length) {
      await this.progressModel.updateOne({ _id: profile._id }, { $set: set }).exec();
    }
    return this.getProgress(userId, now);
  }

  // ─────────── Conteúdo ───────────

  private async contentFor(userId: string) {
    const [templates, overrides, profile, libraryOverrides] = await Promise.all([
      this.templateModel
        .find({ userId: toObjectId(userId) })
        .lean()
        .exec(),
      this.overrideModel
        .find({ userId: toObjectId(userId) })
        .lean()
        .exec(),
      this.progressModel
        .findOne({ userId: toObjectId(userId) })
        .lean()
        .exec(),
      this.libraryModel
        .find({ userId: toObjectId(userId) })
        .lean()
        .exec(),
    ]);
    const resolvedTemplates = mergeTemplates(
      templates.map((t) => ({
        templateId: t.templateId,
        name: t.name,
        segments: t.segments as never,
        restBetweenRoundsSec: t.restBetweenRoundsSec,
        note: t.note,
        updatedBy: t.updatedBy,
      })),
    );
    const sessions = mergeSessions(overrides as never);
    const lookup = lookupFor(resolvedTemplates);
    const extraPunches = profile?.extraPunches ?? [];
    return {
      templates: resolvedTemplates,
      sessions,
      lookup,
      glossary: mergeGlossary(profile?.videos as never),
      library: mergeLibrary(libraryOverrides as never, profile?.videos as never),
      cadence: cadenceByLevel(profile?.cadenceByLevel),
      extraPunches,
      extraNumbers: extraPunches.map((p) => p.number),
    };
  }

  private estimates(session: ResolvedSession, lookup: ReturnType<typeof lookupFor>) {
    const full = estimateBlocks(resolveBlocks(session), lookup);
    const short = estimateBlocks(resolveBlocks(session, { short: true }), lookup);
    return {
      full: {
        minutes: Math.round(full.totalSec / 60),
        workMinutes: Math.round(full.workSec / 60),
        shadowRounds: full.shadowRounds,
      },
      short: {
        minutes: Math.round(short.totalSec / 60),
        workMinutes: Math.round(short.workSec / 60),
        shadowRounds: short.shadowRounds,
      },
    };
  }

  /**
   * Tudo que o app guarda em cache para treinar offline: sessões (com os
   * ajustes e as estimativas), modelos de round, glossário, conquistas.
   */
  async getContent(userId: string, version = 2) {
    const c = await this.contentFor(userId);
    // Versão 1 (app da P2): sem os tipos de segmento novos nem a biblioteca.
    const v2 = version >= 2;
    return {
      // shortBlocks: a versão curta já montada (o app aplica o equipamento, como resolveBlocks).
      sessions: c.sessions.map((s) => ({
        ...s,
        blocks: v2 ? withoutReplaced(s.blocks) : legacyBlocks(s.blocks, itemSeconds),
        shortBlocks: v2
          ? withoutReplaced(shortBlocks(s))
          : legacyBlocks(shortBlocks(s), itemSeconds),
        estimates: this.estimates(s, c.lookup),
      })),
      templates: v2 ? c.templates : this.v1Templates(c.templates),
      glossary: c.glossary,
      ...(v2 && { library: c.library, cadence: c.cadence }),
      extraPunches: c.extraPunches,
      achievements: ACHIEVEMENTS,
      levels: LEVELS.map((level) => ({
        level,
        label: LEVEL_LABEL[level],
        xpTarget: LEVEL_XP_TARGET[level],
      })),
      xpRules: {
        sessionBase: SESSION_BASE_XP,
        perWorkMinute: XP_PER_WORK_MINUTE,
        shortFactor: SHORT_BASE_FACTOR,
        partialFactor: PARTIAL_BASE_FACTOR,
        testBonus: TEST_PASSED_BONUS_XP,
      },
    };
  }

  /** Modelos no formato da P2: os de antes para os do conteúdo base; os do usuário com footwork → free e defense → combo. */
  private v1Templates(templates: ReturnType<typeof mergeTemplates>) {
    const legacy = new Map(LEGACY_ROUND_TEMPLATES.map((t) => [t.id, t] as const));
    return templates.map((t) => {
      const old = !t.custom && legacy.get(t.id);
      return old ? { ...t, ...old } : legacyTemplates([t])[0];
    });
  }

  async listSessions(userId: string, level?: PunchupLevel) {
    const c = await this.contentFor(userId);
    return c.sessions
      .filter((s) => !level || s.level === level)
      .map((s) => ({
        slug: s.slug,
        level: s.level,
        order: s.order,
        isTest: s.isTest,
        title: s.title,
        theme: s.theme,
        coachNote: s.coachNote,
        coachNoteBy: s.coachNoteBy,
        edited: s.edited,
        estimates: this.estimates(s, c.lookup),
      }));
  }

  async getSession(userId: string, slug: string) {
    const c = await this.contentFor(userId);
    const session = c.sessions.find((s) => s.slug === slug);
    if (!session)
      throw new NotFoundException({
        code: 'PUNCHUP_SESSION_NOT_FOUND',
        message: `Sessão ${slug} não existe`,
      });
    const used = new Set(session.blocks.flatMap((b) => b.rounds?.map((r) => r.templateId) ?? []));
    return {
      ...session,
      blocks: withoutReplaced(session.blocks),
      estimates: this.estimates(session, c.lookup),
      templates: c.templates.filter((t) => used.has(t.id)),
    };
  }

  listTemplates(userId: string) {
    return this.contentFor(userId).then((c) => c.templates);
  }

  async getGlossary(userId: string) {
    const c = await this.contentFor(userId);
    return { items: c.glossary, extraPunches: c.extraPunches };
  }

  // ─────────── Ajustes (treinador via Claude, ou o editor do app) ───────────

  async upsertRoundTemplate(
    userId: string,
    templateId: string,
    input: TemplateInput,
    via: EditorVia,
    now = new Date(),
  ) {
    if (!/^[a-z0-9-]{2,40}$/.test(templateId))
      throw bad('INVALID_TEMPLATE_ID', 'templateId: letras minúsculas, números e hífen (2 a 40)');
    const c = await this.contentFor(userId);
    const errors = templateErrors(input, c.extraNumbers);
    if (errors.length) throw bad('INVALID_ROUND_TEMPLATE', errors.join('; '));
    await this.templateModel
      .updateOne(
        { userId: toObjectId(userId), templateId },
        {
          $set: {
            name: input.name.trim(),
            segments: input.segments.map((s) => cleanSegment(s as Record<string, unknown>)),
            restBetweenRoundsSec: input.restBetweenRoundsSec,
            note: input.note?.trim() || undefined,
            updatedBy: { via, at: now },
          },
          $setOnInsert: { userId: toObjectId(userId), templateId },
        },
        { upsert: true },
      )
      .exec();
    return (await this.listTemplates(userId)).find((t) => t.id === templateId)!;
  }

  /** Apaga o modelo do usuário (o do conteúdo base volta a valer). Recusa se uma sessão ajustada usa o modelo só do usuário. */
  async deleteRoundTemplate(userId: string, templateId: string) {
    const c = await this.contentFor(userId);
    const own = c.templates.find((t) => t.id === templateId && t.custom);
    if (!own)
      throw new NotFoundException({
        code: 'ROUND_TEMPLATE_NOT_FOUND',
        message: 'Modelo do usuário não encontrado',
      });
    const base = mergeTemplates([]).some((t) => t.id === templateId);
    const usedBy = c.sessions.filter((s) =>
      s.blocks.some((b) => b.rounds?.some((r) => r.templateId === templateId)),
    );
    if (!base && usedBy.length) {
      throw bad('ROUND_TEMPLATE_IN_USE', `Usado por: ${usedBy.map((s) => s.slug).join(', ')}`);
    }
    await this.templateModel.deleteOne({ userId: toObjectId(userId), templateId }).exec();
    return { deleted: true, restoredBase: base };
  }

  async updateSession(
    userId: string,
    slug: string,
    input: SessionUpdateInput,
    via: EditorVia,
    now = new Date(),
  ) {
    const c = await this.contentFor(userId);
    const current = c.sessions.find((s) => s.slug === slug);
    if (!current)
      throw new NotFoundException({
        code: 'PUNCHUP_SESSION_NOT_FOUND',
        message: `Sessão ${slug} não existe`,
      });
    const filter = { userId: toObjectId(userId), slug };
    if (input.reset) {
      await this.overrideModel.deleteOne(filter).exec();
      return this.getSession(userId, slug);
    }
    const set: Record<string, unknown> = { updatedBy: { via, at: now } };
    if (input.title !== undefined) set.title = input.title.trim();
    if (input.theme !== undefined) set.theme = input.theme.trim();
    if (input.blocks !== undefined) {
      const errors = sessionBlockErrors(
        input.blocks,
        new Set(c.templates.map((t) => t.id)),
        c.extraNumbers,
      );
      if (errors.length) throw bad('INVALID_PUNCHUP_SESSION', errors.join('; '));
      set.blocks = input.blocks;
    }
    const blocks = (input.blocks as typeof current.blocks | undefined) ?? current.blocks;
    const short = input.short ?? (input.blocks ? current.short : undefined);
    if (short) {
      const errors = shortErrors(short, blocks);
      if (errors.length) {
        throw bad(
          'INVALID_PUNCHUP_SESSION',
          `${errors.join('; ')}${input.short ? '' : ' (ajuste também short ao mudar os rounds)'}`,
        );
      }
      set.short = {
        ropeRounds: short.ropeRounds,
        shadowRoundIndexes: short.shadowRoundIndexes,
        keepCircuit: false,
      };
    }
    if (input.coachNote !== undefined) {
      set.coachNote = { text: input.coachNote.trim(), author: 'coach', via, createdAt: now };
    }
    await this.overrideModel
      .updateOne(filter, { $set: set, $setOnInsert: filter }, { upsert: true })
      .exec();
    return this.getSession(userId, slug);
  }

  setCoachNote(
    userId: string,
    slug: string,
    text: string,
    via: EditorVia = 'claude',
    now = new Date(),
  ) {
    return this.updateSession(userId, slug, { coachNote: text }, via, now);
  }

  async setGlossaryVideo(userId: string, itemId: string, url: string, now = new Date()) {
    const c = await this.contentFor(userId);
    const lib = c.library;
    const known =
      c.glossary.some((g) => g.id === itemId) ||
      [...lib.combos, ...lib.drills, ...lib.defenses].some((i) => i.id === itemId);
    if (!known) {
      throw new NotFoundException({
        code: 'GLOSSARY_ITEM_NOT_FOUND',
        message: `Item ${itemId} não está no glossário nem na biblioteca`,
      });
    }
    const value = url.trim();
    if (value && !isYoutubeUrl(value)) {
      throw bad(
        'INVALID_VIDEO_URL',
        'Só links do YouTube (https://www.youtube.com/... ou https://youtu.be/...)',
      );
    }
    const profile = await this.ensureProfile(userId, now);
    await this.progressModel
      .updateOne(
        { _id: profile._id },
        value ? { $set: { [`videos.${itemId}`]: value } } : { $unset: { [`videos.${itemId}`]: 1 } },
      )
      .exec();
    return { itemId, videoUrl: value };
  }

  // ─────────── Biblioteca e cadência (P4, treinador via MCP) ───────────

  async getLibrary(userId: string, filter: { kind?: LibraryKind; level?: PunchupLevel } = {}) {
    const c = await this.contentFor(userId);
    const lvl = <T extends { level: PunchupLevel }>(items: T[]) =>
      filter.level ? items.filter((i) => i.level === filter.level) : items;
    const all = !filter.kind;
    return {
      ...((all || filter.kind === 'combo') && { combos: lvl(c.library.combos) }),
      ...((all || filter.kind === 'drill') && { drills: lvl(c.library.drills) }),
      ...((all || filter.kind === 'defense') && { defenses: lvl(c.library.defenses) }),
      ...(all && { themes: lvl(c.library.themes) }),
      cadence: c.cadence,
    };
  }

  /** Adiciona (sem id) ou edita (com id) um item da biblioteca. */
  async upsertLibraryItem(
    userId: string,
    input: LibraryItemInput,
    via: EditorVia,
    now = new Date(),
  ) {
    const c = await this.contentFor(userId);
    const list = this.libraryList(c.library, input.kind);
    const data = { ...input.data };
    for (const key of ['combo', 'counter'] as const) {
      if (typeof data[key] === 'string') data[key] = normalizeCombo(data[key]);
    }
    const existing = input.id ? list.find((i) => i.id === input.id) : undefined;
    if (input.id && !existing) {
      throw new NotFoundException({
        code: 'LIBRARY_ITEM_NOT_FOUND',
        message: `Item ${input.id} não existe (${input.kind})`,
      });
    }
    const errors = libraryItemErrors(input.kind, data, !existing, c.extraNumbers);
    if (errors.length) throw bad('INVALID_LIBRARY_ITEM', errors.join('; '));
    const itemId = existing?.id ?? this.newLibraryId(input.kind, data, list);
    const filter = { userId: toObjectId(userId), kind: input.kind, itemId };
    const prior = await this.libraryModel.findOne(filter).lean().exec();
    const merged = { ...(prior?.data ?? {}), ...data };
    await this.libraryModel
      .updateOne(
        filter,
        {
          $set: { data: merged, updatedBy: { via, at: now } },
          $setOnInsert: { ...filter, active: true, custom: !existing },
        },
        { upsert: true },
      )
      .exec();
    const after = await this.contentFor(userId);
    return this.libraryList(after.library, input.kind).find((i) => i.id === itemId)!;
  }

  /** Desativa (o motor para de sortear) ou reativa um item da biblioteca. */
  async setLibraryItemActive(
    userId: string,
    kind: LibraryKind,
    itemId: string,
    active: boolean,
    via: EditorVia,
    now = new Date(),
  ) {
    const c = await this.contentFor(userId);
    const item = this.libraryList(c.library, kind).find((i) => i.id === itemId);
    if (!item) {
      throw new NotFoundException({
        code: 'LIBRARY_ITEM_NOT_FOUND',
        message: `Item ${itemId} não existe (${kind})`,
      });
    }
    const filter = { userId: toObjectId(userId), kind, itemId };
    await this.libraryModel
      .updateOne(
        filter,
        {
          $set: { active, updatedBy: { via, at: now } },
          $setOnInsert: { ...filter, data: {}, custom: false },
        },
        { upsert: true },
      )
      .exec();
    return { kind, id: itemId, active };
  }

  /** Cadência padrão de um nível (treinador). minSec e maxSec null voltam ao padrão do conteúdo. */
  async setLevelCadence(
    userId: string,
    level: PunchupLevel,
    minSec: number | null,
    maxSec: number | null,
    now = new Date(),
  ) {
    if (!LEVELS.includes(level))
      throw bad('INVALID_LEVEL', 'level: beginner, intermediate ou advanced');
    const profile = await this.ensureProfile(userId, now);
    if (minSec === null && maxSec === null) {
      await this.progressModel
        .updateOne({ _id: profile._id }, { $unset: { [`cadenceByLevel.${level}`]: 1 } })
        .exec();
    } else {
      const errors = cadenceErrors(minSec, maxSec);
      if (errors.length) throw bad('INVALID_CADENCE', errors.join('; '));
      await this.progressModel
        .updateOne(
          { _id: profile._id },
          { $set: { [`cadenceByLevel.${level}`]: { minSec, maxSec } } },
        )
        .exec();
    }
    const c = await this.contentFor(userId);
    return { cadence: c.cadence };
  }

  private libraryList(lib: ReturnType<typeof mergeLibrary>, kind: LibraryKind) {
    return kind === 'combo' ? lib.combos : kind === 'drill' ? lib.drills : lib.defenses;
  }

  private newLibraryId(
    kind: LibraryKind,
    data: Record<string, unknown>,
    list: Array<{ id: string }>,
  ) {
    const source = String(kind === 'combo' ? data.combo : (data.name ?? ''));
    const slug =
      source
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 30) || 'item';
    const base = `${libraryIdPrefix[kind]}x-${slug}`;
    const ids = new Set(list.map((i) => i.id));
    let id = base;
    for (let n = 2; ids.has(id); n++) id = `${base}-${n}`;
    return id;
  }

  async setExtraPunch(
    userId: string,
    input: { number: number; name?: string; description?: string },
    now = new Date(),
  ) {
    const profile = await this.ensureProfile(userId, now);
    const others = profile.extraPunches.filter((p) => p.number !== input.number);
    const name = input.name?.trim();
    if (!name) {
      const c = await this.contentFor(userId);
      const used = c.sessions.some((s) =>
        s.blocks.some((b) =>
          b.rounds?.some((r) =>
            r.combos?.some((combo) =>
              combo.split('-').some((t) => t.replace(/b$/, '') === String(input.number)),
            ),
          ),
        ),
      );
      const usedInTemplate = c.templates.some((t) =>
        t.segments.some((seg) =>
          seg.combos?.some((combo) =>
            combo.split('-').some((tok) => tok.replace(/b$/, '') === String(input.number)),
          ),
        ),
      );
      if (used || usedInTemplate)
        throw bad('PUNCH_IN_USE', `O golpe ${input.number} está em combos: troque-os antes`);
    }
    const next = name
      ? [
          ...others,
          {
            number: input.number,
            name,
            ...(input.description?.trim() && { description: input.description.trim() }),
          },
        ]
      : others;
    next.sort((a, b) => a.number - b.number);
    await this.progressModel
      .updateOne({ _id: profile._id }, { $set: { extraPunches: next } })
      .exec();
    return { extraPunches: next };
  }

  // ─────────── Sessões feitas ───────────

  private dayOf(date: string | undefined, now: Date) {
    const today = getSaoPauloStartOfDayUtc(now);
    const day = date ? parseSaoPauloDay(date, 'date') : today;
    if (day > today || day < addSaoPauloDays(today, -MAX_OFFLINE_DAYS)) {
      throw bad('INVALID_DATE', `date deve ser entre ${MAX_OFFLINE_DAYS} dias atrás e hoje`);
    }
    return day;
  }

  /** A sessão escolhida como vai ser feita (versão curta, equipamento) e a estimativa. */
  private async plan(
    userId: string,
    choice: { slug: string; short?: boolean; equipment?: string[] },
  ) {
    const c = await this.contentFor(userId);
    const content = c.sessions.find((s) => s.slug === choice.slug);
    if (!content)
      throw new NotFoundException({
        code: 'PUNCHUP_SESSION_NOT_FOUND',
        message: `Sessão ${choice.slug} não existe`,
      });
    const blocks = resolveBlocks(content, { short: choice.short, equipment: choice.equipment });
    return { content, blocks, est: estimateBlocks(blocks, c.lookup) };
  }

  private async newSessionDoc(userId: string, clientId: string, choice: SessionChoice, now: Date) {
    const { content, est } = await this.plan(userId, choice);
    return {
      userId: toObjectId(userId),
      clientId,
      slug: content.slug,
      level: content.level,
      isTest: content.isTest,
      title: content.title,
      date: this.dayOf(choice.date, now),
      startedAt: choice.startedAt ? new Date(choice.startedAt) : now,
      status: 'in_progress' as const,
      short: !!choice.short,
      equipment: choice.equipment ?? [],
      shadowRoundsPlanned: est.shadowRounds,
    };
  }

  /** Começa a sessão. Idempotente por clientId (a fila offline pode repetir). */
  async startSession(userId: string, clientId: string, choice: SessionChoice, now = new Date()) {
    await this.ensureProfile(userId, now);
    const existing = await this.sessionModel
      .findOne({ userId: toObjectId(userId), clientId })
      .exec();
    if (existing) return existing;
    const doc = await this.newSessionDoc(userId, clientId, choice, now);
    try {
      return await this.sessionModel.create(doc);
    } catch (err) {
      if ((err as { code?: number }).code === 11000) {
        return this.sessionModel.findOne({ userId: toObjectId(userId), clientId }).exec();
      }
      throw err;
    }
  }

  /** "Senti dor": o treino fica salvo e marcado com dor. */
  async reportPain(
    userId: string,
    clientId: string,
    input: { outcome: 'stopped' | 'discomfort'; at?: string; note?: string },
    now = new Date(),
  ) {
    const session = await this.sessionModel
      .findOne({ userId: toObjectId(userId), clientId })
      .exec();
    if (!session)
      throw new NotFoundException({
        code: 'PUNCHUP_SESSION_NOT_FOUND',
        message: 'Sessão não encontrada',
      });
    session.pain = {
      at: input.at ? new Date(input.at) : now,
      outcome: input.outcome,
      ...(input.note?.trim() && { note: input.note.trim() }),
    };
    await session.save();
    return session;
  }

  /**
   * Conclusão com feedback: XP, prova, nível, conquistas e o dia de boxe
   * (Activity). Idempotente: repetir devolve o mesmo resultado.
   */
  async completeSession(userId: string, clientId: string, input: CompleteInput, now = new Date()) {
    const profile = await this.ensureProfile(userId, now);
    let session = await this.sessionModel.findOne({ userId: toObjectId(userId), clientId }).exec();
    if (session?.status === 'completed') return this.completionResult(userId, session, now);

    if (!session) {
      const doc = await this.newSessionDoc(userId, clientId, input, now);
      try {
        session = await this.sessionModel.create(doc);
      } catch (err) {
        if ((err as { code?: number }).code !== 11000) throw err;
        session = (await this.sessionModel
          .findOne({ userId: toObjectId(userId), clientId })
          .exec())!;
        if (session.status === 'completed') return this.completionResult(userId, session, now);
      }
    }
    if (input.pain && !session.pain) {
      session.pain = {
        at: input.pain.at ? new Date(input.pain.at) : now,
        outcome: input.pain.outcome,
        ...(input.pain.note?.trim() && { note: input.pain.note.trim() }),
      };
    }
    const stoppedForPain = session.pain?.outcome === 'stopped';
    const skipped = uniqueSkips(input.skippedRounds ?? []);
    // Round pulado: não completou todos (e reprova a prova), mas a sessão não vira "parcial".
    const completedAll = input.completedAll && !stoppedForPain && skipped.length === 0;
    // Fator 0,5 só para quem encerra antes do fim. App antigo (sem endedEarly): "não completei" vale como antes.
    const partial =
      stoppedForPain || input.endedEarly === true || (!input.completedAll && skipped.length === 0);
    const { est, blocks } = await this.plan(userId, {
      slug: session.slug,
      short: session.short,
      equipment: session.equipment,
    });
    const plannedRounds = blocks
      .filter((b) => b.kind === 'rope' || b.kind === 'shadow')
      .reduce((n, b) => n + (b.rounds?.length ?? 0), 0);
    // A prova não entra na trilha: pulou, reprovou (completedAll falso).
    const onTrack =
      !session.isTest &&
      trackDoneRule({ completedAll, partial, skippedRounds: skipped.length, plannedRounds });
    const workSec = Math.min(input.workSec, Math.round(est.workSec * WORK_SLACK));
    const shadowRoundsDone = Math.min(input.shadowRoundsDone, session.shadowRoundsPlanned);

    // A prova só vale liberada; feita antes, conta como sessão normal.
    let passed: boolean | null = null;
    if (session.isTest) {
      const unlocked = await this.testUnlockedFor(
        userId,
        session.level,
        profile.levelStartedAt,
        now,
      );
      passed =
        unlocked &&
        testPassedRule({
          completedAll,
          pain: !!session.pain,
          technique: input.technique,
          breath: input.breath,
        });
    }
    const total = sessionXp({
      level: session.level,
      workSec,
      completedAll,
      partial,
      short: session.short,
      testPassed: !!passed,
    });
    const work = Math.floor(workSec / 60) * XP_PER_WORK_MINUTE;
    const bonus = passed ? TEST_PASSED_BONUS_XP : 0;

    session.status = 'completed';
    session.completedAt = input.completedAt ? new Date(input.completedAt) : now;
    session.workSec = workSec;
    session.durationSec = input.durationSec;
    session.shadowRoundsDone = shadowRoundsDone;
    session.skippedRounds = skipped.map((r) => ({
      blockIndex: r.blockIndex,
      kind: r.kind,
      round: r.round,
      ...(r.title?.trim() && { title: r.title.trim() }),
    }));
    session.endedEarly = input.endedEarly ?? null;
    session.trackDone = onTrack;
    session.feedback = {
      completedAll,
      breath: input.breath,
      technique: input.technique,
      effort: input.effort,
      ...(input.note?.trim() && { note: input.note.trim() }),
    };
    session.xp = { base: total - work - bonus, work, bonus, total };
    session.testPassed = passed;

    // Prova aprovada no nível atual: sobe (o Avançado fica livre para repetir).
    if (passed && session.level === profile.level) {
      const to = nextLevel(profile.level);
      session.levelUp = { from: profile.level, to };
      await this.progressModel
        .updateOne(
          { _id: profile._id },
          {
            $addToSet: { testsPassed: profile.level },
            // O nível novo começa logo depois da prova (ela fica no XP do nível anterior).
            ...(to && {
              $set: { level: to, levelStartedAt: new Date(session.completedAt.getTime() + 1) },
            }),
          },
        )
        .exec();
    } else if (passed) {
      await this.progressModel
        .updateOne({ _id: profile._id }, { $addToSet: { testsPassed: session.level } })
        .exec();
    }

    await session.save();
    await this.markBoxingDay(userId, session.date, 'punchup');
    session.newAchievements = await this.unlockAchievements(userId, session.completedAt, now);
    await session.save();
    return this.completionResult(userId, session, now);
  }

  private async completionResult(userId: string, session: PunchupSessionDocument, now: Date) {
    const progress = await this.getProgress(userId, now);
    return {
      session,
      xp: session.xp,
      testPassed: session.testPassed,
      levelUp: session.levelUp,
      newAchievements: ACHIEVEMENTS.filter((a) => session.newAchievements.includes(a.id)),
      progress,
      boxingDay: true,
    };
  }

  /** Dia de boxe: cria a Activity ou acrescenta a origem (dado antigo sem origem era academia). */
  private async markBoxingDay(
    userId: string,
    day: Date,
    source: 'gym' | 'punchup',
    gym?: Record<string, unknown>,
  ) {
    const filter = { userId: toObjectId(userId), date: day, type: 'boxing' as const };
    const existing = await this.activityModel.findOne(filter).exec();
    const sources = new Set<string>(
      existing ? (existing.sources?.length ? existing.sources : ['gym']) : [],
    );
    sources.add(source);
    const update: Record<string, unknown> = { sources: [...sources] };
    if (gym) update.gym = gym;
    return this.activityModel
      .findOneAndUpdate(filter, { $set: update, $setOnInsert: filter }, { upsert: true, new: true })
      .exec();
  }

  async listHistory(userId: string, range: { from?: string; to?: string } = {}, now = new Date()) {
    const end = range.to ? parseSaoPauloDay(range.to, 'to') : getSaoPauloStartOfDayUtc(now);
    const start = range.from ? parseSaoPauloDay(range.from, 'from') : addSaoPauloDays(end, -30);
    if (start > end) throw bad('INVALID_RANGE', 'from deve ser antes de to');
    if (end.getTime() - start.getTime() > 366 * 86_400_000)
      throw bad('INVALID_RANGE', 'Intervalo de no máximo 366 dias');
    const [sessions, days] = await Promise.all([
      this.sessionModel
        .find({ userId: toObjectId(userId), date: { $gte: start, $lte: end } })
        .sort({ date: -1, startedAt: -1 })
        .lean()
        .exec(),
      this.activityModel
        .find({ userId: toObjectId(userId), type: 'boxing', date: { $gte: start, $lte: end } })
        .sort({ date: -1 })
        .lean()
        .exec(),
    ]);
    return {
      sessions: sessions.map((s) => ({
        clientId: s.clientId,
        day: saoPauloDayKey(s.date),
        slug: s.slug,
        title: s.title,
        level: s.level,
        isTest: s.isTest,
        status: s.status,
        short: s.short,
        equipment: s.equipment,
        workMinutes: Math.round(s.workSec / 60),
        durationMinutes: Math.round(s.durationSec / 60),
        shadowRounds: `${s.shadowRoundsDone}/${s.shadowRoundsPlanned}`,
        skippedRounds: (s.skippedRounds ?? []).map((r) => ({
          kind: r.kind,
          round: r.round + 1,
          ...(r.title && { title: r.title }),
        })),
        endedEarly: s.endedEarly ?? null,
        trackDone: s.status === 'completed' ? countsOnTrack(s) : false,
        feedback: s.feedback,
        pain: s.pain,
        xp: s.xp?.total ?? 0,
        testPassed: s.testPassed,
      })),
      boxingDays: days.map((d) => ({
        _id: d._id,
        day: saoPauloDayKey(d.date),
        sources: d.sources?.length ? d.sources : ['gym'],
        gym: d.gym ?? null,
        gymXp: gymDayXp(d),
      })),
    };
  }

  // ─────────── Boxe na academia ───────────

  /**
   * Formulário "Registrar boxe na academia": completa o dia de boxe (o mesmo
   * do "fiz boxe hoje") com os detalhes; um por dia, o último vale.
   */
  async logGymBoxing(userId: string, input: GymBoxingInput, now = new Date()) {
    await this.ensureProfile(userId, now);
    const today = getSaoPauloStartOfDayUtc(now);
    const day = input.date ? parseSaoPauloDay(input.date, 'date') : today;
    if (day > today) throw bad('INVALID_DATE', 'Datas futuras não são permitidas');
    const gym = {
      durationMin: input.durationMin ?? null,
      activities: input.activities ?? [],
      moreIntense: !!input.moreIntense,
      progress: gymProgress(input.progress),
      ...(input.notes?.trim() && { notes: input.notes.trim() }),
    };
    const activity = await this.markBoxingDay(userId, day, 'gym', gym);
    const newAchievements = await this.unlockAchievements(userId, now, now);
    return {
      activity,
      xp: gymDayXp(activity!),
      newAchievements: ACHIEVEMENTS.filter((a) => newAchievements.includes(a.id)),
      progress: await this.getProgress(userId, now),
    };
  }

  // ─────────── Progresso, XP, conquistas ───────────

  private async loadDone(userId: string, since: Date) {
    const [sessions, gymDays] = await Promise.all([
      this.sessionModel
        .find({ userId: toObjectId(userId), status: 'completed', date: { $gte: since } })
        .select(
          'slug level isTest short completedAt date shadowRoundsDone xp feedback testPassed trackDone',
        )
        .lean()
        .exec(),
      this.activityModel
        .find({ userId: toObjectId(userId), type: 'boxing', date: { $gte: since } })
        .select('date sources gym')
        .lean()
        .exec(),
    ]);
    return { sessions: sessions as unknown as DoneSession[], gymDays };
  }

  private levelSlugs(sessions: ResolvedSession[], level: PunchupLevel) {
    return sessions.filter((s) => s.level === level && !s.isTest).map((s) => s.slug);
  }

  private async testUnlockedFor(
    userId: string,
    level: PunchupLevel,
    levelStartedAt: Date,
    now: Date,
  ) {
    const profile = await this.ensureProfile(userId, now);
    const { sessions, gymDays } = await this.loadDone(userId, profile.startedAt);
    const { levelXp } = xpTotals(sessions, gymDays, levelStartedAt);
    const c = await this.contentFor(userId);
    return testUnlocked(levelStateOf(level, sessions, levelXp, this.levelSlugs(c.sessions, level)))
      .unlocked;
  }

  /** Grava as conquistas novas; devolve os ids desbloqueados agora. */
  private async unlockAchievements(userId: string, at: Date, now: Date) {
    const profile = await this.ensureProfile(userId, now);
    const { sessions, gymDays } = await this.loadDone(userId, profile.startedAt);
    const fresh = await this.progressModel.findById(profile._id).lean().exec();
    const stats = achievementStats(sessions, gymDays, fresh?.testsPassed ?? [], now);
    const have = new Set((fresh?.achievements ?? []).map((a) => a.id));
    const unlocked = achievementProgress(stats)
      .filter((a) => a.done && !have.has(a.id))
      .map((a) => a.id);
    if (unlocked.length) {
      await this.progressModel
        .updateOne(
          { _id: profile._id },
          { $push: { achievements: { $each: unlocked.map((id) => ({ id, unlockedAt: at })) } } },
        )
        .exec();
    }
    return unlocked;
  }

  /**
   * Hub e Trilha: nível, XP, prova, a próxima sessão, as sessões feitas,
   * conquistas e a semana de boxe (meta separada da de força).
   */
  async getProgress(userId: string, now = new Date()) {
    const profile = await this.ensureProfile(userId, now);
    const c = await this.contentFor(userId);
    const { sessions, gymDays } = await this.loadDone(userId, profile.startedAt);
    const { totalXp, levelXp } = xpTotals(sessions, gymDays, profile.levelStartedAt);
    const level = profile.level;
    const slugs = this.levelSlugs(c.sessions, level);
    const unlock = testUnlocked(levelStateOf(level, sessions, levelXp, slugs));
    const trackFree = profile.testsPassed.includes('advanced');

    const bySlug = new Map<string, { count: number; completedAll: boolean; lastAt: Date | null }>();
    for (const s of sessions) {
      const cur = bySlug.get(s.slug) ?? { count: 0, completedAll: false, lastAt: null };
      cur.count += 1;
      cur.completedAll ||= countsOnTrack(s);
      if (!cur.lastAt || s.completedAt > cur.lastAt) cur.lastAt = s.completedAt;
      bySlug.set(s.slug, cur);
    }
    const levelSessions = c.sessions
      .filter((s) => s.level === level)
      .sort((a, b) => a.order - b.order);
    const next = this.nextSession(levelSessions, bySlug, unlock.unlocked, trackFree);
    const track = LEVELS.map((l) => ({
      level: l,
      label: LEVEL_LABEL[l],
      state:
        l === level ? 'current' : LEVELS.indexOf(l) < LEVELS.indexOf(level) ? 'done' : 'locked',
      sessions: c.sessions
        .filter((s) => s.level === l)
        .sort((a, b) => a.order - b.order)
        .map((s) => {
          const done = bySlug.get(s.slug);
          let state: 'done' | 'next' | 'locked' | 'available';
          if (l !== level)
            state = LEVELS.indexOf(l) < LEVELS.indexOf(level) || trackFree ? 'available' : 'locked';
          else if (s.slug === next?.slug) state = 'next';
          else if (done?.completedAll) state = 'done';
          else if (s.isTest)
            state = unlock.unlocked || profile.testsPassed.includes(l) ? 'available' : 'locked';
          else state = trackFree || done ? 'available' : 'locked';
          return {
            slug: s.slug,
            order: s.order,
            isTest: s.isTest,
            title: s.title,
            theme: s.theme,
            state,
            timesDone: done?.count ?? 0,
            lastAt: done?.lastAt ?? null,
          };
        }),
    }));

    const progressById = new Map(
      achievementProgress(achievementStats(sessions, gymDays, profile.testsPassed, now)).map(
        (a) => [a.id, a] as const,
      ),
    );
    const unlockedAt = new Map(profile.achievements.map((a) => [a.id, a.unlockedAt] as const));
    const achievements = ACHIEVEMENTS.map((a) => ({
      ...a,
      unlockedAt: unlockedAt.get(a.id) ?? null,
      current: progressById.get(a.id)?.current ?? 0,
      target: progressById.get(a.id)?.target ?? 1,
    }));
    const last = [...profile.achievements].sort(
      (a, b) => b.unlockedAt.getTime() - a.unlockedAt.getTime(),
    )[0];

    const today = getSaoPauloStartOfDayUtc(now);
    const weekDays = await this.weekBoxingDays(userId, today);
    return {
      level,
      levelLabel: LEVEL_LABEL[level],
      levelStartedAt: profile.levelStartedAt,
      startedAt: profile.startedAt,
      totalXp,
      levelXp,
      levelXpTarget: LEVEL_XP_TARGET[level],
      testUnlocked: unlock.unlocked,
      testMissing: unlock.missing,
      testsPassed: profile.testsPassed,
      trackFree,
      next: next
        ? {
            slug: next.slug,
            title: next.title,
            theme: next.theme,
            isTest: next.isTest,
            order: next.order,
            coachNote: next.coachNote,
            estimates: this.estimates(next, c.lookup),
          }
        : null,
      levelSessionCount: slugs.length,
      levelSessionsDone: slugs.filter((s) => bySlug.get(s)?.completedAll).length,
      track,
      achievements,
      lastAchievement: last ? (achievements.find((a) => a.id === last.id) ?? null) : null,
      week: {
        boxingDays: weekDays.length,
        target: profile.settings?.weeklyBoxingTarget ?? DEFAULT_WEEKLY_BOXING_TARGET,
        days: weekDays,
      },
      settings: {
        ...(profile.toObject().settings ?? {}),
        heavyLegWorkoutIds: (profile.settings?.heavyLegWorkoutIds ?? []).map(String),
      },
    };
  }

  /** Próxima da trilha: a primeira não completa; todas feitas → prova (se liberada) ou a menos recente. */
  private nextSession(
    levelSessions: ResolvedSession[],
    bySlug: Map<string, { count: number; completedAll: boolean; lastAt: Date | null }>,
    testIsUnlocked: boolean,
    trackFree: boolean,
  ): ResolvedSession | null {
    const normal = levelSessions.filter((s) => !s.isTest);
    const test = levelSessions.find((s) => s.isTest);
    if (!trackFree) {
      const pending = normal.find((s) => !bySlug.get(s.slug)?.completedAll);
      if (pending) return pending;
      if (testIsUnlocked && test) return test;
    }
    const oldest = [...normal].sort(
      (a, b) =>
        (bySlug.get(a.slug)?.lastAt?.getTime() ?? 0) - (bySlug.get(b.slug)?.lastAt?.getTime() ?? 0),
    )[0];
    return oldest ?? null;
  }

  /** Dias de boxe (academia + PunchUp) da semana de hoje (seg–dom, SP). */
  private async weekBoxingDays(userId: string, today: Date) {
    const week = saoPauloWeekStart(today);
    const days = await this.activityModel
      .find({
        userId: toObjectId(userId),
        type: 'boxing',
        date: { $gte: addSaoPauloDays(today, -7), $lte: addSaoPauloDays(today, 7) },
      })
      .select('date sources')
      .lean()
      .exec();
    return days
      .filter((d) => saoPauloWeekStart(d.date) === week)
      .map((d) => ({
        day: saoPauloDayKey(d.date),
        sources: d.sources?.length ? d.sources : ['gym'],
      }))
      .sort((a, b) => a.day.localeCompare(b.day));
  }

  // ─────────── Avisos do "Antes do treino" ───────────

  async precheck(userId: string, slug: string, short: boolean, now = new Date()) {
    const profile = await this.ensureProfile(userId, now);
    const c = await this.contentFor(userId);
    const session = c.sessions.find((s) => s.slug === slug);
    if (!session)
      throw new NotFoundException({
        code: 'PUNCHUP_SESSION_NOT_FOUND',
        message: `Sessão ${slug} não existe`,
      });
    const today = getSaoPauloStartOfDayUtc(now);
    const [days, todayCount, heavy] = await Promise.all([
      this.activityModel
        .find({
          userId: toObjectId(userId),
          type: 'boxing',
          date: { $gte: addSaoPauloDays(today, -7), $lte: today },
        })
        .select('date')
        .lean()
        .exec(),
      this.sessionModel.countDocuments({ userId: toObjectId(userId), date: today }).exec(),
      this.heavyLegsNext(userId, profile.settings?.heavyLegWorkoutIds?.map(String) ?? [], now),
    ]);
    const result = punchupWarnings({
      level: session.level,
      short,
      boxingDaysThisWeekBeforeToday: boxingDaysInWeekBefore(
        days.map((d) => d.date),
        today,
      ),
      punchupSessionsToday: todayCount,
      heavyLegsNext: heavy,
    });
    return { slug, short, ...result };
  }

  /**
   * Próximo treino de perna pesada. Modo programa: o próximo da fila (não há
   * dia fixo, então "o próximo treino"). Ficha semanal: o dia de amanhã.
   * Treinos marcados nas configurações valem; sem marcação, os que têm
   * exercício principal de perna ou glúteo.
   */
  async heavyLegsNext(
    userId: string,
    configured: string[],
    now = new Date(),
  ): Promise<{ name: string; when: 'tomorrow' | 'next' } | null> {
    const program = await this.program.getProgram(userId);
    if (program?.active) {
      const next = await this.program.getNextInQueue(userId, now).catch(() => null);
      const w = next?.workout as
        | {
            _id: Types.ObjectId;
            name: string;
            label?: string;
            exercises: Array<{ isMain?: boolean; muscleGroup?: string }>;
          }
        | null
        | undefined;
      if (!w) return null;
      const heavy = configured.length
        ? configured.includes(String(w._id))
        : isHeavyLegWorkout(w.exercises);
      return heavy ? { name: `o treino ${workoutLabel(w)}`, when: 'next' } : null;
    }
    const sheet = await this.sheetModel
      .findOne({ userId: toObjectId(userId) })
      .select('days')
      .lean()
      .exec();
    const tomorrow = getDayOfWeek(new Date(now.getTime() + 86_400_000));
    const day = sheet?.days.find((d) => d.dayOfWeek === tomorrow);
    if (!day || day.status !== 'training' || !isHeavyLegWorkout(day.exercises)) return null;
    return { name: 'o treino de amanhã', when: 'tomorrow' };
  }
}
