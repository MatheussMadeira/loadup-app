import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { isValidObjectIdString, toObjectId } from '../common/utils/object-id.util';
import {
  addSaoPauloDays,
  getSaoPauloStartOfDayUtc,
  parseSaoPauloDay,
  saoPauloDayKey,
} from '../common/utils/timezone.util';
import {
  TrainingSession,
  TrainingSessionDocument,
  SessionProgramContext,
} from '../training-session/schemas/training-session.schema';
import { TrainingSessionService } from '../training-session/training-session.service';
import { Workout, WorkoutDocument, workoutLabel } from '../workouts/workout.schema';
import { Activity, ActivityDocument, ActivityType } from './activity.schema';
import { DEFAULT_WEEKLY_SESSION_TARGET, Program, ProgramDocument } from './program.schema';
import { MAX_PROGRAM_WORKOUTS } from './dto/program.dto';
import { saoPauloWeekStart } from '../progression/week-streak';
import {
  buildQueue,
  CycleInfo,
  cycleInfo,
  cutRecommendation,
  QueueWorkout,
  weekSummary,
} from './program.insights';
import {
  boxingLowRatingsWarning,
  programStarted,
  trainingPosition,
  DEFAULT_WEEKS,
  isDeload,
  minGapWarnings,
  nextInRotation,
  ProgramWarning,
  scaleExercises,
  WeekPlan,
  weekPlan,
} from './program.logic';

/** Quanto tempo um início de treino guardado offline ainda é aceito. */
const MAX_OFFLINE_START_DAYS = 3;

export interface ProgramInput {
  name?: string;
  startDate: string;
  cycleWeeks?: number;
  weeks?: WeekPlan[] | Array<Partial<WeekPlan> & { week: number; volumeMultiplier: number }>;
  rotation: string[];
  optional?: string[];
  restRules?: Array<{ workoutIds: string[]; minHours: number }>;
  active?: boolean;
  weeklySessionTarget?: number;
}

@Injectable()
export class ProgramService {
  constructor(
    @InjectModel(Program.name) private readonly programModel: Model<ProgramDocument>,
    @InjectModel(Workout.name) private readonly workoutModel: Model<WorkoutDocument>,
    @InjectModel(Activity.name) private readonly activityModel: Model<ActivityDocument>,
    @InjectModel(TrainingSession.name)
    private readonly sessionModel: Model<TrainingSessionDocument>,
    private readonly sessions: TrainingSessionService,
  ) {}

  /** O programa do usuário (ativo ou não), ou null: sem programa = ficha semanal. */
  getProgram(userId: string) {
    return this.programModel.findOne({ userId: toObjectId(userId) }).exec();
  }

  private async requireActive(userId: string) {
    const program = await this.getProgram(userId);
    if (!program || !program.active) {
      throw new NotFoundException({
        message: 'Modo programa não está ativo',
        code: 'PROGRAM_NOT_ACTIVE',
      });
    }
    return program;
  }

  /** Cria ou substitui o programa. Liga o modo programa, salvo active: false. */
  async upsertProgram(userId: string, data: ProgramInput) {
    const cycleWeeks = data.cycleWeeks ?? 4;
    const weeks = this.resolveWeeks(cycleWeeks, data.weeks);
    const rotation = data.rotation;
    const optional = data.optional ?? [];
    const all = [...rotation, ...optional];
    if (new Set(all).size !== all.length) {
      throw new BadRequestException({
        message: 'Um treino aparece mais de uma vez na fila/opcionais',
        code: 'INVALID_PROGRAM',
      });
    }
    const ruleIds = (data.restRules ?? []).flatMap((r) => r.workoutIds);
    const owned = await this.workoutModel
      .find({
        userId: toObjectId(userId),
        _id: { $in: [...new Set([...all, ...ruleIds])].map(toObjectId) },
      })
      .select('_id')
      .lean()
      .exec();
    const ownedIds = new Set(owned.map((w) => String(w._id)));
    const missing = [...all, ...ruleIds].filter((id) => !ownedIds.has(id));
    if (missing.length) {
      throw new NotFoundException({
        message: `Treino não encontrado: ${[...new Set(missing)].join(', ')}`,
        code: 'WORKOUT_NOT_FOUND',
      });
    }
    return this.programModel
      .findOneAndUpdate(
        { userId: toObjectId(userId) },
        {
          $set: {
            name: data.name ?? 'Programa',
            startDate: parseSaoPauloDay(data.startDate, 'startDate'),
            cycleWeeks,
            weeks,
            rotation: rotation.map(toObjectId),
            optional: optional.map(toObjectId),
            restRules: (data.restRules ?? []).map((r) => ({
              workoutIds: r.workoutIds.map(toObjectId),
              minHours: r.minHours,
            })),
            active: data.active ?? true,
            weeklySessionTarget: data.weeklySessionTarget ?? DEFAULT_WEEKLY_SESSION_TARGET,
          },
          $setOnInsert: { userId: toObjectId(userId) },
        },
        { upsert: true, new: true, runValidators: true },
      )
      .exec();
  }

  /**
   * Atualização parcial (MCP update_program): o que não vier fica como está.
   * Mudar cycleWeeks sem mandar weeks mantém as semanas que existem (as novas
   * entram sem RIR e sem deload). Sem programa ainda: rotation obrigatória,
   * startDate padrão hoje e o modo programa liga.
   */
  async updateProgram(userId: string, data: Partial<ProgramInput>, now = new Date()) {
    const current = await this.getProgram(userId);
    if (!current && !data.rotation?.length) {
      throw new BadRequestException({
        message: 'Para criar o programa, informe a fila (rotation)',
        code: 'PROGRAM_ROTATION_REQUIRED',
      });
    }
    const rotation = data.rotation ?? current!.rotation.map(String);
    if (rotation.length > MAX_PROGRAM_WORKOUTS) {
      throw new BadRequestException({
        message: `A fila tem no máximo ${MAX_PROGRAM_WORKOUTS} treinos`,
        code: 'INVALID_PROGRAM',
      });
    }
    const cycleWeeks = data.cycleWeeks ?? current?.cycleWeeks ?? DEFAULT_WEEKS.length;
    let weeks: ProgramInput['weeks'] = data.weeks;
    if (!weeks && current) {
      const byWeek = new Map((current.weeks as WeekPlan[]).map((w) => [w.week, w]));
      weeks = Array.from({ length: cycleWeeks }, (_, i) => {
        const w = byWeek.get(i + 1);
        return w
          ? {
              week: w.week,
              rirMin: w.rirMin ?? null,
              rirMax: w.rirMax ?? null,
              volumeMultiplier: w.volumeMultiplier,
            }
          : { week: i + 1, rirMin: null, rirMax: null, volumeMultiplier: 1 };
      });
    }
    return this.upsertProgram(userId, {
      name: data.name ?? current?.name,
      startDate:
        data.startDate ?? saoPauloDayKey(current?.startDate ?? getSaoPauloStartOfDayUtc(now)),
      cycleWeeks,
      weeks,
      rotation,
      optional: data.optional ?? current?.optional.map(String) ?? [],
      restRules:
        data.restRules ??
        current?.restRules.map((r) => ({
          workoutIds: r.workoutIds.map(String),
          minHours: r.minHours,
        })) ??
        [],
      active: data.active ?? current?.active ?? true,
      weeklySessionTarget:
        data.weeklySessionTarget ?? current?.weeklySessionTarget ?? DEFAULT_WEEKLY_SESSION_TARGET,
    });
  }

  private resolveWeeks(cycleWeeks: number, weeks?: ProgramInput['weeks']): WeekPlan[] {
    if (!weeks) {
      if (cycleWeeks === DEFAULT_WEEKS.length) return DEFAULT_WEEKS;
      return Array.from({ length: cycleWeeks }, (_, i) => ({
        week: i + 1,
        rirMin: null,
        rirMax: null,
        volumeMultiplier: 1,
      }));
    }
    const numbers = weeks.map((w) => w.week).sort((a, b) => a - b);
    const expected = Array.from({ length: cycleWeeks }, (_, i) => i + 1);
    if (numbers.join() !== expected.join()) {
      throw new BadRequestException({
        message: `weeks precisa ter as semanas 1 a ${cycleWeeks}, uma vez cada`,
        code: 'INVALID_PROGRAM',
      });
    }
    return weeks
      .map((w) => {
        const rirMin = w.rirMin ?? null;
        const rirMax = w.rirMax ?? rirMin;
        if (rirMin !== null && rirMax !== null && rirMax < rirMin) {
          throw new BadRequestException({
            message: `Semana ${w.week}: rirMax menor que rirMin`,
            code: 'INVALID_PROGRAM',
          });
        }
        return {
          week: w.week,
          rirMin,
          rirMax: rirMax ?? null,
          volumeMultiplier: w.volumeMultiplier,
        };
      })
      .sort((a, b) => a.week - b.week);
  }

  async setActive(userId: string, active: boolean) {
    const program = await this.programModel
      .findOneAndUpdate({ userId: toObjectId(userId) }, { $set: { active } }, { new: true })
      .exec();
    if (!program)
      throw new NotFoundException({
        message: 'Programa não encontrado',
        code: 'PROGRAM_NOT_FOUND',
      });
    return program;
  }

  /**
   * Treinos da fila concluídos desde o início do programa até `now`, do mais
   * antigo ao mais novo. É o que move a semana (não os dias).
   */
  private async rotationSessions(program: ProgramDocument, now: Date) {
    const rotation = program.rotation.map((id) => toObjectId(String(id)));
    if (!rotation.length) return [];
    const sessions = await this.sessionModel
      .find({
        userId: program.userId,
        status: 'completed',
        workoutId: { $in: rotation },
        date: { $gte: getSaoPauloStartOfDayUtc(program.startDate) },
      })
      .select('date completedAt')
      .lean()
      .exec();
    return sessions
      .map((s) => ({ date: s.date, at: s.completedAt ?? s.date }))
      .filter((s) => s.at <= now)
      .sort((a, b) => a.at.getTime() - b.at.getTime());
  }

  /** Onde o programa está: ciclo e semana pelos treinos feitos, RIR alvo e volume. */
  async contextFor(
    program: ProgramDocument,
    now = new Date(),
  ): Promise<
    SessionProgramContext & {
      started: boolean;
      weekSessionsDone: number;
      weekSessions: number;
      weekStartDate: Date | null;
    }
  > {
    const done = await this.rotationSessions(program, now);
    const position = trainingPosition(done.length, program.rotation.length, program.cycleWeeks);
    const plan = weekPlan(program.weeks as WeekPlan[], position.week);
    return {
      cycle: position.cycle,
      week: position.week,
      started: programStarted(program.startDate, now) || done.length > 0,
      weekSessionsDone: position.weekSessionsDone,
      weekSessions: position.weekSessions,
      weekStartDate: position.weekSessionsDone
        ? done[done.length - position.weekSessionsDone].date
        : null,
      rirMin: plan.rirMin,
      rirMax: plan.rirMax,
      volumeMultiplier: plan.volumeMultiplier,
      deload: isDeload(plan),
    };
  }

  /** Dados que a fila, o próximo e os avisos usam. */
  private async queueState(program: ProgramDocument, userId: string, now: Date) {
    const rotationIds = program.rotation.map(String);
    const optionalIds = program.optional.map(String);
    const allIds = [...rotationIds, ...optionalIds];

    const workouts = await this.workoutModel
      .find({ userId: toObjectId(userId), _id: { $in: allIds.map(toObjectId) } })
      .lean()
      .exec();
    const byId = new Map(workouts.map((w) => [String(w._id), w]));
    const names = new Map(workouts.map((w) => [String(w._id), w.name]));

    // Última vez que cada treino do programa foi concluído (até agora).
    const lastDone = await this.sessionModel
      .aggregate<{ _id: Types.ObjectId; at: Date; date: Date }>([
        {
          $match: {
            userId: toObjectId(userId),
            status: 'completed',
            workoutId: { $in: allIds.map(toObjectId) },
          },
        },
        { $project: { workoutId: 1, date: 1, at: { $ifNull: ['$completedAt', '$date'] } } },
        { $match: { at: { $lte: now } } },
        { $sort: { at: -1 } },
        { $group: { _id: '$workoutId', at: { $first: '$at' }, date: { $first: '$date' } } },
      ])
      .exec();
    const lastDoneAt = new Map(lastDone.map((d) => [String(d._id), d.at]));
    const lastRotation = lastDone
      .filter((d) => rotationIds.includes(String(d._id)))
      .sort((a, b) => b.at.getTime() - a.at.getTime())[0];
    const nextId = nextInRotation(
      rotationIds.filter((id) => byId.has(id)),
      lastRotation ? String(lastRotation._id) : null,
    );
    const rules = program.restRules.map((r) => ({
      workoutIds: r.workoutIds.map(String),
      minHours: r.minHours,
    }));
    const queueWorkout = (id: string): QueueWorkout => {
      const w = byId.get(id)!;
      return { id, name: w.name, label: workoutLabel(w) };
    };
    return {
      rotationIds: rotationIds.filter((id) => byId.has(id)),
      optionalIds: optionalIds.filter((id) => byId.has(id)),
      allIds: allIds.filter((id) => byId.has(id)),
      byId,
      names,
      lastDoneAt,
      nextId,
      rules,
      queueWorkout,
    };
  }

  /**
   * GET /program/next: o próximo treino da fila em destaque, as outras opções
   * com o volume da semana já aplicado, e os avisos.
   */
  async getNext(userId: string, now = new Date()) {
    const program = await this.requireActive(userId);
    const full = await this.contextFor(program, now);
    const context = {
      ...sessionContext(full),
      started: full.started,
      weekSessionsDone: full.weekSessionsDone,
      weekSessions: full.weekSessions,
    };
    const { allIds, optionalIds, byId, names, lastDoneAt, nextId, rules } = await this.queueState(
      program,
      userId,
      now,
    );

    const today = getSaoPauloStartOfDayUtc(now);
    const [todaySession, boxingToday, ratedSessions] = await Promise.all([
      this.sessionModel.findOne({ userId: toObjectId(userId), date: today }).exec(),
      this.activityModel.exists({ userId: toObjectId(userId), date: today, type: 'boxing' }).exec(),
      this.sessionModel
        .find({
          userId: toObjectId(userId),
          status: 'completed',
          'ratings.boxing': { $exists: true },
        })
        .sort({ date: -1, completedAt: -1 })
        .limit(10)
        .select('ratings')
        .lean()
        .exec(),
    ]);

    const warnings: ProgramWarning[] = [];
    if (todaySession?.status === 'completed') {
      warnings.push({ code: 'already_trained_today', message: 'Você já treinou hoje' });
    }
    if (boxingToday) {
      warnings.push({
        code: 'boxing_today',
        message:
          'Boxe registrado hoje: musculação depois do boxe ou com 6 h de intervalo, nunca antes',
      });
    }
    const boxingLow = boxingLowRatingsWarning(
      ratedSessions.map((s) => s.ratings?.boxing).filter((r): r is number => typeof r === 'number'),
      allIds
        .filter((id) => byId.get(id)?.exercises.some((e) => e.groupId))
        .map((id) => workoutLabel(byId.get(id)!)),
    );
    if (boxingLow) warnings.push(boxingLow);

    const options = allIds.map((id) => {
      const workout = byId.get(id)!;
      return {
        workoutId: id,
        name: workout.name,
        label: workoutLabel(workout),
        optional: optionalIds.includes(id),
        isNext: id === nextId,
        lastDoneAt: lastDoneAt.get(id) ?? null,
        exercises: scaleExercises(workout.exercises, context.volumeMultiplier),
        warnings: minGapWarnings(id, rules, lastDoneAt, names, now),
      };
    });

    return {
      program: {
        _id: program._id,
        name: program.name,
        startDate: program.startDate,
        cycleWeeks: program.cycleWeeks,
      },
      ...context,
      label: programLabel(context),
      next: options.find((o) => o.isNext) ?? null,
      options,
      warnings,
      todaySession,
    };
  }

  // ---- Fase 2e: fila, ciclo, corte e semana

  /**
   * getQueue: cada treino do programa com o estado (done, next, blocked,
   * optional, pending). A regra de descanso é aviso forte, não trava.
   */
  async getQueue(userId: string, now = new Date()) {
    const program = await this.requireActive(userId);
    const state = await this.queueState(program, userId, now);
    const queue = buildQueue({
      rotation: state.rotationIds.map(state.queueWorkout),
      optional: state.optionalIds.map(state.queueWorkout),
      nextId: state.nextId,
      lastDoneAt: state.lastDoneAt,
      rules: state.rules,
      now,
    });
    return { ...(await this.cycleFor(program, now)), queue };
  }

  /** getNextInQueue: o próximo da fila e, se a regra de descanso pede espera, até quando. */
  async getNextInQueue(userId: string, now = new Date()) {
    const { queue } = await this.getQueue(userId, now);
    const next = queue.find((q) => q.state === 'next');
    if (!next) return { workout: null, blockedUntil: null, reason: null };
    const program = await this.requireActive(userId);
    const workout = await this.workoutModel
      .findOne({ _id: toObjectId(next.workoutId) })
      .lean()
      .exec();
    const context = await this.contextFor(program, now);
    return {
      workout: workout
        ? {
            ...workout,
            label: next.label,
            exercises: scaleExercises(workout.exercises, context.volumeMultiplier),
          }
        : null,
      blockedUntil: next.blockedUntil,
      reason: next.reason,
    };
  }

  async cycleFor(program: ProgramDocument, now: Date): Promise<CycleInfo & { label: string }> {
    const context = await this.contextFor(program, now);
    const info = cycleInfo({
      ...context,
      cycleWeeks: program.cycleWeeks,
      weeks: program.weeks as WeekPlan[],
      now,
    });
    return { ...info, label: programLabel(context) };
  }

  /** getCurrentCycle: ciclo e semana do dia (SP), RIR alvo, deload e o +1 incremento de começo de ciclo. */
  async getCurrentCycle(userId: string, date?: string, now = new Date()) {
    const program = await this.requireActive(userId);
    const at = date ? new Date(parseSaoPauloDay(date, 'date').getTime() + 12 * 3_600_000) : now;
    return this.cycleFor(program, at);
  }

  /**
   * getCutRecommendation: 2 notas de boxe ≤ 5 seguidas → cortar os
   * circuitos; se continuar → também os acessórios. Com os exercícios de cada
   * treino do programa que entram no corte.
   */
  async getCutRecommendation(userId: string) {
    const program = await this.getProgram(userId);
    const ids = program?.active ? [...program.rotation, ...program.optional] : [];
    const [rated, workouts] = await Promise.all([
      this.sessionModel
        .find({
          userId: toObjectId(userId),
          status: 'completed',
          'ratings.boxing': { $exists: true },
        })
        .sort({ date: -1, completedAt: -1 })
        .limit(10)
        .select('ratings')
        .lean()
        .exec(),
      ids.length
        ? this.workoutModel
            .find({ userId: toObjectId(userId), _id: { $in: ids } })
            .lean()
            .exec()
        : Promise.resolve([]),
    ]);
    const order = new Map(ids.map((id, i) => [String(id), i]));
    return cutRecommendation(
      rated.map((s) => s.ratings?.boxing).filter((r): r is number => typeof r === 'number'),
      workouts
        .sort((a, b) => (order.get(String(a._id)) ?? 0) - (order.get(String(b._id)) ?? 0))
        .map((w) => ({
          id: String(w._id),
          name: w.name,
          label: workoutLabel(w),
          exercises: w.exercises,
        })),
    );
  }

  /**
   * getWeekSummary: a semana (seg–dom, SP) do dia pedido: treinos por dia,
   * dias de boxe, dias livres e a meta semanal (padrão 3).
   */
  async getWeekSummary(userId: string, date?: string, now = new Date()) {
    const day = date ? parseSaoPauloDay(date, 'date') : getSaoPauloStartOfDayUtc(now);
    const [y, m, d] = new Date(saoPauloWeekStart(day)).toISOString().slice(0, 10).split('-');
    const start = parseSaoPauloDay(`${y}-${m}-${d}`, 'date');
    const end = addSaoPauloDays(start, 6);
    const [program, sessions, boxing] = await Promise.all([
      this.getProgram(userId),
      this.sessionModel
        .find({
          userId: toObjectId(userId),
          date: { $gte: start, $lte: end },
          status: { $ne: 'skipped' },
        })
        .select('date status workoutId workoutName')
        .lean()
        .exec(),
      this.activityModel
        .find({ userId: toObjectId(userId), date: { $gte: start, $lte: end }, type: 'boxing' })
        .select('date')
        .lean()
        .exec(),
    ]);
    const workoutIds = [
      ...new Set(
        sessions
          .map((s) => s.workoutId)
          .filter(Boolean)
          .map(String),
      ),
    ];
    const workouts = workoutIds.length
      ? await this.workoutModel
          .find({ _id: { $in: workoutIds.map(toObjectId) } })
          .select('name label')
          .lean()
          .exec()
      : [];
    return weekSummary({
      date: day,
      now,
      target: program?.weeklySessionTarget ?? DEFAULT_WEEKLY_SESSION_TARGET,
      sessions,
      boxingDays: boxing.map((b) => b.date),
      labels: new Map(workouts.map((w) => [String(w._id), workoutLabel(w)])),
    });
  }

  /** Começa (ou retoma) a sessão de hoje com um treino do programa. */
  async startSession(
    userId: string,
    workoutId: string,
    options: { clientId?: string; date?: string } = {},
    now = new Date(),
  ) {
    const today = getSaoPauloStartOfDayUtc(now);
    const day = options.date ? parseSaoPauloDay(options.date, 'date') : today;
    if (day > today || day < addSaoPauloDays(today, -MAX_OFFLINE_START_DAYS)) {
      throw new BadRequestException({
        message: `date deve ser entre ${MAX_OFFLINE_START_DAYS} dias atrás e hoje`,
        code: 'INVALID_DATE',
      });
    }
    const program = await this.requireActive(userId);
    const inProgram = [...program.rotation, ...program.optional].some(
      (id) => String(id) === workoutId,
    );
    if (!inProgram) {
      throw new BadRequestException({
        message: 'Esse treino não está no programa',
        code: 'WORKOUT_NOT_IN_PROGRAM',
      });
    }
    const workout = await this.workoutModel
      .findOne({ _id: toObjectId(workoutId), userId: toObjectId(userId) })
      .lean()
      .exec();
    if (!workout)
      throw new NotFoundException({ message: 'Treino não encontrado', code: 'WORKOUT_NOT_FOUND' });
    // O ciclo e a semana do dia em que o treino começou (meio-dia para não cair na borda).
    const context = sessionContext(
      await this.contextFor(
        program,
        day.getTime() === today.getTime() ? now : new Date(day.getTime() + 12 * 3_600_000),
      ),
    );
    const session = await this.sessions.startWorkoutSession(userId, workout, context, {
      clientId: options.clientId,
      day,
    });
    return {
      session,
      workout: {
        ...workout,
        exercises: scaleExercises(workout.exercises, context.volumeMultiplier),
      },
      ...context,
      label: programLabel(context),
    };
  }

  // ---- Activities ("fiz boxe hoje")

  async logActivity(userId: string, type: ActivityType, date?: string) {
    const day = date ? parseSaoPauloDay(date, 'date') : getSaoPauloStartOfDayUtc(new Date());
    if (day > new Date())
      throw new BadRequestException({
        message: 'Datas futuras não são permitidas',
        code: 'INVALID_DATE',
      });
    // Dia que só tinha a sessão do PunchUp ganha a origem academia; dado antigo sem origem fica como está.
    await this.activityModel
      .updateOne(
        { userId: toObjectId(userId), date: day, type, 'sources.0': { $exists: true } },
        { $addToSet: { sources: 'gym' } },
      )
      .exec();
    return this.activityModel
      .findOneAndUpdate(
        { userId: toObjectId(userId), date: day, type },
        { $setOnInsert: { userId: toObjectId(userId), date: day, type, sources: ['gym'] } },
        { upsert: true, new: true },
      )
      .exec();
  }

  /** Atividades no intervalo (padrão: últimos 30 dias). */
  listActivities(userId: string, from?: string, to?: string) {
    const end = to ? parseSaoPauloDay(to, 'to') : getSaoPauloStartOfDayUtc(new Date());
    const start = from ? parseSaoPauloDay(from, 'from') : addSaoPauloDays(end, -30);
    return this.activityModel
      .find({ userId: toObjectId(userId), date: { $gte: start, $lte: end } })
      .sort({ date: -1 })
      .exec();
  }

  /**
   * Desfaz o "fiz boxe hoje". Se o dia também tem sessão do PunchUp, ele
   * continua como dia de boxe: sai só a parte da academia (e os detalhes).
   */
  async deleteActivity(userId: string, activityId: string) {
    const filter = isValidObjectIdString(activityId)
      ? { _id: toObjectId(activityId), userId: toObjectId(userId) }
      : null;
    const kept = filter
      ? await this.activityModel
          .findOneAndUpdate(
            { ...filter, sources: 'punchup' },
            { $pull: { sources: 'gym' }, $unset: { gym: 1 } },
            { new: true },
          )
          .exec()
      : null;
    if (kept) return { deleted: true, keptPunchup: true };
    const result = filter ? await this.activityModel.deleteOne(filter).exec() : { deletedCount: 0 };
    if (!result.deletedCount)
      throw new NotFoundException({
        message: 'Atividade não encontrada',
        code: 'ACTIVITY_NOT_FOUND',
      });
    return { deleted: true };
  }
}

/** "ciclo 2 · semana 3 · RIR 1–2" (ou "· deload"). */
/** Só o que a sessão guarda do programa (ciclo, semana, RIR, volume, deload). */
function sessionContext(c: SessionProgramContext): SessionProgramContext {
  return {
    cycle: c.cycle,
    week: c.week,
    rirMin: c.rirMin,
    rirMax: c.rirMax,
    volumeMultiplier: c.volumeMultiplier,
    deload: c.deload,
  };
}

export function programLabel(context: {
  cycle: number;
  week: number;
  rirMin: number | null;
  rirMax: number | null;
  deload: boolean;
}) {
  const parts = [`ciclo ${context.cycle}`, `semana ${context.week}`];
  if (context.deload) parts.push('deload');
  else if (context.rirMin !== null) {
    parts.push(
      context.rirMax !== null && context.rirMax !== context.rirMin
        ? `RIR ${context.rirMin}–${context.rirMax}`
        : `RIR ${context.rirMin}`,
    );
  }
  return parts.join(' · ');
}
