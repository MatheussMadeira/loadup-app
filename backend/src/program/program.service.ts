import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { isValidObjectIdString, toObjectId } from '../common/utils/object-id.util';
import {
  addSaoPauloDays,
  getSaoPauloStartOfDayUtc,
  parseSaoPauloDay,
} from '../common/utils/timezone.util';
import {
  TrainingSession,
  TrainingSessionDocument,
  SessionProgramContext,
} from '../training-session/schemas/training-session.schema';
import { TrainingSessionService } from '../training-session/training-session.service';
import { Workout, WorkoutDocument } from '../workouts/workout.schema';
import { Activity, ActivityDocument, ActivityType } from './activity.schema';
import { Program, ProgramDocument } from './program.schema';
import {
  boxingLowRatingsWarning,
  cyclePosition,
  DEFAULT_WEEKS,
  isDeload,
  minGapWarnings,
  nextInRotation,
  ProgramWarning,
  scaleExercises,
  WeekPlan,
  weekPlan,
} from './program.logic';

export interface ProgramInput {
  name?: string;
  startDate: string;
  cycleWeeks?: number;
  weeks?: WeekPlan[] | Array<Partial<WeekPlan> & { week: number; volumeMultiplier: number }>;
  rotation: string[];
  optional?: string[];
  restRules?: Array<{ workoutIds: string[]; minHours: number }>;
  active?: boolean;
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
      throw new NotFoundException({ message: 'Modo programa não está ativo', code: 'PROGRAM_NOT_ACTIVE' });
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
      throw new BadRequestException('Um treino aparece mais de uma vez na fila/opcionais');
    }
    const ruleIds = (data.restRules ?? []).flatMap((r) => r.workoutIds);
    const owned = await this.workoutModel
      .find({ userId: toObjectId(userId), _id: { $in: [...new Set([...all, ...ruleIds])].map(toObjectId) } })
      .select('_id')
      .lean()
      .exec();
    const ownedIds = new Set(owned.map((w) => String(w._id)));
    const missing = [...all, ...ruleIds].filter((id) => !ownedIds.has(id));
    if (missing.length) {
      throw new NotFoundException(`Treino não encontrado: ${[...new Set(missing)].join(', ')}`);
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
          },
          $setOnInsert: { userId: toObjectId(userId) },
        },
        { upsert: true, new: true, runValidators: true },
      )
      .exec();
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
      throw new BadRequestException(`weeks precisa ter as semanas 1 a ${cycleWeeks}, uma vez cada`);
    }
    return weeks
      .map((w) => {
        const rirMin = w.rirMin ?? null;
        const rirMax = w.rirMax ?? rirMin;
        if (rirMin !== null && rirMax !== null && rirMax < rirMin) {
          throw new BadRequestException(`Semana ${w.week}: rirMax menor que rirMin`);
        }
        return { week: w.week, rirMin, rirMax: rirMax ?? null, volumeMultiplier: w.volumeMultiplier };
      })
      .sort((a, b) => a.week - b.week);
  }

  async setActive(userId: string, active: boolean) {
    const program = await this.programModel
      .findOneAndUpdate({ userId: toObjectId(userId) }, { $set: { active } }, { new: true })
      .exec();
    if (!program) throw new NotFoundException({ message: 'Programa não encontrado', code: 'PROGRAM_NOT_FOUND' });
    return program;
  }

  /** Onde o programa está hoje: ciclo, semana, RIR alvo e volume. */
  contextFor(program: ProgramDocument, now = new Date()): SessionProgramContext & { started: boolean } {
    const position = cyclePosition(program.startDate, now, program.cycleWeeks);
    const plan = weekPlan(program.weeks as WeekPlan[], position.week);
    return {
      cycle: position.cycle,
      week: position.week,
      started: position.started,
      rirMin: plan.rirMin,
      rirMax: plan.rirMax,
      volumeMultiplier: plan.volumeMultiplier,
      deload: isDeload(plan),
    };
  }

  /**
   * GET /program/next: o próximo treino da fila em destaque, as outras opções
   * (A, B, C, D) com o volume da semana já aplicado, e os avisos.
   */
  async getNext(userId: string, now = new Date()) {
    const program = await this.requireActive(userId);
    const context = this.contextFor(program, now);
    const rotationIds = program.rotation.map(String);
    const optionalIds = program.optional.map(String);
    const allIds = [...rotationIds, ...optionalIds];

    const workouts = await this.workoutModel
      .find({ userId: toObjectId(userId), _id: { $in: allIds.map(toObjectId) } })
      .lean()
      .exec();
    const byId = new Map(workouts.map((w) => [String(w._id), w]));
    const names = new Map(workouts.map((w) => [String(w._id), w.name]));

    // Última vez que cada treino do programa foi concluído.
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

    const today = getSaoPauloStartOfDayUtc(now);
    const [todaySession, boxingToday, ratedSessions] = await Promise.all([
      this.sessionModel.findOne({ userId: toObjectId(userId), date: today }).exec(),
      this.activityModel.exists({ userId: toObjectId(userId), date: today, type: 'boxing' }).exec(),
      this.sessionModel
        .find({ userId: toObjectId(userId), status: 'completed', 'ratings.boxing': { $exists: true } })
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
        message: 'Boxe registrado hoje: musculação depois do boxe ou com 6 h de intervalo, nunca antes',
      });
    }
    const boxingLow = boxingLowRatingsWarning(
      ratedSessions.map((s) => s.ratings?.boxing).filter((r): r is number => typeof r === 'number'),
    );
    if (boxingLow) warnings.push(boxingLow);

    const rules = program.restRules.map((r) => ({
      workoutIds: r.workoutIds.map(String),
      minHours: r.minHours,
    }));
    const options = allIds
      .filter((id) => byId.has(id))
      .map((id) => {
        const workout = byId.get(id)!;
        return {
          workoutId: id,
          name: workout.name,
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

  /** Começa (ou retoma) a sessão de hoje com um treino do programa. */
  async startSession(userId: string, workoutId: string, now = new Date()) {
    const program = await this.requireActive(userId);
    const inProgram = [...program.rotation, ...program.optional].some((id) => String(id) === workoutId);
    if (!inProgram) {
      throw new BadRequestException('Esse treino não está no programa');
    }
    const workout = await this.workoutModel
      .findOne({ _id: toObjectId(workoutId), userId: toObjectId(userId) })
      .lean()
      .exec();
    if (!workout) throw new NotFoundException('Treino não encontrado');
    const { started: _started, ...context } = this.contextFor(program, now);
    const session = await this.sessions.startWorkoutSession(userId, workout, context);
    return {
      session,
      workout: { ...workout, exercises: scaleExercises(workout.exercises, context.volumeMultiplier) },
      ...context,
      label: programLabel(context),
    };
  }

  // ---- Activities ("fiz boxe hoje")

  async logActivity(userId: string, type: ActivityType, date?: string) {
    const day = date ? parseSaoPauloDay(date, 'date') : getSaoPauloStartOfDayUtc(new Date());
    if (day > new Date()) throw new BadRequestException('Datas futuras não são permitidas');
    return this.activityModel
      .findOneAndUpdate(
        { userId: toObjectId(userId), date: day, type },
        { $setOnInsert: { userId: toObjectId(userId), date: day, type } },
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

  async deleteActivity(userId: string, activityId: string) {
    const result = isValidObjectIdString(activityId)
      ? await this.activityModel.deleteOne({ _id: toObjectId(activityId), userId: toObjectId(userId) }).exec()
      : { deletedCount: 0 };
    if (!result.deletedCount) throw new NotFoundException('Atividade não encontrada');
    return { deleted: true };
  }
}

/** "ciclo 2 · semana 3 · RIR 1–2" (ou "· deload"). */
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
