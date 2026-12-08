import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { exerciseRef, isSameExercise } from '../common/utils/exercise-match.util';
import { toObjectId } from '../common/utils/object-id.util';
import { escapeRegex } from '../common/utils/regex.util';
import {
  addSaoPauloDays,
  getSaoPauloStartOfDayUtc,
  parseSaoPauloDay,
  saoPauloDayKey,
} from '../common/utils/timezone.util';
import { ExerciseCatalogService } from '../exercise-catalog/exercise-catalog.service';
import { Activity, ActivityDocument } from '../program/activity.schema';
import { SessionRecord } from '../training-session/schemas/session-record.schema';
import {
  TrainingSession,
  TrainingSessionDocument,
} from '../training-session/schemas/training-session.schema';
import { countsForWeeklyVolume, isWorkSet, normalizeSeriesType } from '../common/series/series-type';
import { normalizeExerciseName } from '../common/utils/exercise-name.util';
import { Workout, WorkoutDocument } from '../workouts/workout.schema';
import { saoPauloWeekStart } from './week-streak';
import {
  estimateE1rm,
  sessionCycleLabel,
  WEEKLY_SETS_TARGET,
  weeklySetsStatus,
  weeklySetWeight,
} from './progress.logic';

const DEFAULT_RANGE_DAYS = 30;
const MAX_RANGE_DAYS = 366;

type LeanRecord = SessionRecord & { _id?: Types.ObjectId };

/** Série como o histórico devolve: só os campos que existem nela. */
function setView(r: LeanRecord) {
  return {
    type: normalizeSeriesType(r.seriesType) ?? r.seriesType,
    order: r.seriesOrder,
    ...(r.weight !== undefined && r.weight !== null && { weight: r.weight }),
    ...(r.repsCompleted !== undefined && r.repsCompleted !== null && { reps: r.repsCompleted }),
    ...(r.durationSec !== undefined && { durationSec: r.durationSec }),
    ...(r.distanceM !== undefined && { distanceM: r.distanceM }),
    ...(r.rirActual !== undefined && { rirActual: r.rirActual }),
    restTime: r.restTime,
  };
}

const loadVolume = (r: LeanRecord) =>
  typeof r.weight === 'number' && typeof r.repsCompleted === 'number' ? r.weight * r.repsCompleted : 0;

/**
 * Leitura do histórico para a camada de serviço (REST, MCP, IA):
 * getHistory (sessões, séries e cargas num intervalo) e getProgress
 * (evolução de carga e volume de um exercício, pelo id).
 */
@Injectable()
export class HistoryService {
  constructor(
    @InjectModel(TrainingSession.name)
    private readonly sessionModel: Model<TrainingSessionDocument>,
    @InjectModel(Activity.name)
    private readonly activityModel: Model<ActivityDocument>,
    @InjectModel(Workout.name)
    private readonly workoutModel: Model<WorkoutDocument>,
    private readonly catalog: ExerciseCatalogService,
  ) {}

  private range(from?: string, to?: string) {
    const end = to ? parseSaoPauloDay(to, 'to') : getSaoPauloStartOfDayUtc(new Date());
    const start = from ? parseSaoPauloDay(from, 'from') : addSaoPauloDays(end, -(DEFAULT_RANGE_DAYS - 1));
    if (start > end) throw new BadRequestException({ message: 'from deve ser antes de to', code: 'INVALID_RANGE' });
    if ((end.getTime() - start.getTime()) / 86_400_000 > MAX_RANGE_DAYS) {
      throw new BadRequestException({ message: `Intervalo máximo de ${MAX_RANGE_DAYS} dias`, code: 'INVALID_RANGE' });
    }
    return { start, end };
  }

  /**
   * getHistory: sessões feitas no intervalo (concluídas, ou em andamento com
   * séries), com as séries agrupadas por exercício, volume (kg × reps) e as
   * atividades (boxe) do período. Padrão: últimos 30 dias.
   */
  async getHistory(userId: string, { from, to }: { from?: string; to?: string } = {}) {
    const { start, end } = this.range(from, to);
    const [sessions, activities] = await Promise.all([
      this.sessionModel
        .find({
          userId: toObjectId(userId),
          date: { $gte: start, $lte: end },
          $or: [{ status: 'completed' }, { 'records.0': { $exists: true }, status: { $ne: 'skipped' } }],
        })
        .sort({ date: -1 })
        .lean()
        .exec(),
      this.activityModel
        .find({ userId: toObjectId(userId), date: { $gte: start, $lte: end } })
        .sort({ date: -1 })
        .lean()
        .exec(),
    ]);

    let totalSets = 0;
    let totalVolume = 0;
    const sessionViews = sessions.map((session) => {
      const groups = new Map<string, { exerciseId: Types.ObjectId | null; name: string; sets: ReturnType<typeof setView>[]; volume: number }>();
      for (const record of (session.records ?? []) as LeanRecord[]) {
        const key = record.exerciseId ? String(record.exerciseId) : `name:${record.exerciseName}`;
        const group = groups.get(key) ?? {
          exerciseId: record.exerciseId ?? null,
          name: record.exerciseName,
          sets: [],
          volume: 0,
        };
        group.sets.push(setView(record));
        group.volume += loadVolume(record);
        groups.set(key, group);
      }
      const exercises = [...groups.values()].map((g) => ({
        ...g,
        sets: g.sets.sort((a, b) => a.order - b.order),
      }));
      const volume = exercises.reduce((sum, e) => sum + e.volume, 0);
      const sets = (session.records ?? []).length;
      totalSets += sets;
      totalVolume += volume;
      return {
        _id: session._id,
        date: session.date,
        day: saoPauloDayKey(session.date),
        status: session.status,
        workoutId: session.workoutId ?? null,
        workoutName: session.workoutName ?? null,
        dayOfWeek: session.dayOfWeek,
        program: session.program ?? null,
        ratings: session.ratings ?? null,
        activeSeconds: session.activeSeconds ?? 0,
        completedAt: session.completedAt ?? null,
        totalSets: sets,
        totalVolume: volume,
        exercises,
      };
    });

    return {
      from: saoPauloDayKey(start),
      to: saoPauloDayKey(end),
      totals: { sessions: sessionViews.length, sets: totalSets, volume: totalVolume },
      sessions: sessionViews,
      activities: activities.map((a) => ({ _id: a._id, date: a.date, day: saoPauloDayKey(a.date), type: a.type })),
    };
  }

  /**
   * getProgress: por sessão, a melhor série de trabalho (work e failure; mais
   * carga, no empate mais reps), o maior e1RM (Epley ajustado pelo RIR), o
   * volume (kg × reps das séries de trabalho), a semana de deload marcada e o
   * rótulo do ciclo. Séries de tempo/distância: o maior tempo e a distância
   * total. Casa pelo exerciseId e, para registros sem id, pelo nome.
   */
  async getProgress(userId: string, exerciseId: string) {
    const exercise = await this.catalog.getExercise(userId, exerciseId);
    const ref = exerciseRef(exercise._id, exercise.name);
    const sessions = await this.sessionModel
      .find({
        userId: toObjectId(userId),
        status: { $ne: 'skipped' },
        records: {
          $elemMatch: {
            $or: [
              { exerciseId: exercise._id },
              { exerciseName: new RegExp(`^\\s*${escapeRegex(exercise.name.trim())}\\s*$`, 'i') },
            ],
          },
        },
      })
      .sort({ date: 1 })
      .lean()
      .exec();

    let personalRecord: { weight: number; reps: number; date: Date } | null = null;
    let bestE1rm: { e1rm: number; date: Date } | null = null;
    const points = sessions
      .map((session) => {
        const records = ((session.records ?? []) as LeanRecord[]).filter((r) => isSameExercise(r, ref));
        if (!records.length) return null;
        let best: { weight: number; reps: number; rirActual?: number } | null = null;
        let e1rm: number | null = null;
        let volume = 0;
        let workSets = 0;
        let maxDurationSec: number | null = null;
        let totalDistanceM: number | null = null;
        for (const r of records) {
          const work = isWorkSet(r.seriesType);
          if (work) workSets += 1;
          if (work && typeof r.weight === 'number' && typeof r.repsCompleted === 'number') {
            volume += r.weight * r.repsCompleted;
            if (!best || r.weight > best.weight || (r.weight === best.weight && r.repsCompleted > best.reps)) {
              best = { weight: r.weight, reps: r.repsCompleted, ...(r.rirActual !== undefined && { rirActual: r.rirActual }) };
            }
            const estimate = estimateE1rm(r.weight, r.repsCompleted, r.rirActual);
            if (estimate !== null && (e1rm === null || estimate > e1rm)) e1rm = estimate;
          }
          if (work && typeof r.durationSec === 'number') maxDurationSec = Math.max(maxDurationSec ?? 0, r.durationSec);
          if (work && typeof r.distanceM === 'number') totalDistanceM = (totalDistanceM ?? 0) + r.distanceM;
        }
        if (
          best &&
          (!personalRecord ||
            best.weight > personalRecord.weight ||
            (best.weight === personalRecord.weight && best.reps > personalRecord.reps))
        ) {
          personalRecord = { weight: best.weight, reps: best.reps, date: session.date };
        }
        if (e1rm !== null && (!bestE1rm || e1rm > bestE1rm.e1rm)) bestE1rm = { e1rm, date: session.date };
        return {
          sessionId: session._id,
          date: session.date,
          day: saoPauloDayKey(session.date),
          workoutName: session.workoutName ?? null,
          deload: session.program?.deload ?? false,
          cycle: session.program?.cycle ?? null,
          week: session.program?.week ?? null,
          cycleLabel: sessionCycleLabel(session.program),
          sets: records.length,
          workSets,
          bestSet: best,
          e1rm,
          volume,
          ...(maxDurationSec !== null && { maxDurationSec }),
          ...(totalDistanceM !== null && { totalDistanceM }),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    return {
      exercise,
      totalSessions: points.length,
      personalRecord,
      bestE1rm,
      sessions: points,
    };
  }

  /**
   * getWeeklySetsByMuscle: séries por grupo muscular na semana (seg–dom, SP)
   * do dia pedido. Contam work, failure e drop; unilateral registrada por
   * lado vale meia de cada lado. Grupo: o do catálogo pelo exerciseId, senão o
   * do exercício no treino da sessão, senão o do catálogo pelo nome, senão
   * "Outros". Alvo 10–12.
   */
  async getWeeklySetsByMuscle(userId: string, week?: string) {
    const day = week ? parseSaoPauloDay(week, 'week') : getSaoPauloStartOfDayUtc(new Date());
    const start = parseSaoPauloDay(new Date(saoPauloWeekStart(day)).toISOString().slice(0, 10), 'week');
    const end = addSaoPauloDays(start, 6);
    const sessions = await this.sessionModel
      .find({ userId: toObjectId(userId), date: { $gte: start, $lte: end }, status: { $ne: 'skipped' } })
      .select('records workoutId')
      .lean()
      .exec();
    const records = sessions.flatMap((s) =>
      ((s.records ?? []) as LeanRecord[])
        .filter((r) => countsForWeeklyVolume(r.seriesType))
        .map((r) => ({ record: r, workoutId: s.workoutId ? String(s.workoutId) : null })),
    );
    const workoutIds = [...new Set(records.map((r) => r.workoutId).filter((id): id is string => !!id))];
    const [workouts, index] = await Promise.all([
      workoutIds.length
        ? this.workoutModel.find({ _id: { $in: workoutIds.map(toObjectId) }, userId: toObjectId(userId) }).select('exercises.name exercises.muscleGroup').lean().exec()
        : Promise.resolve([]),
      this.catalog.muscleGroupIndex(
        userId,
        records.map((r) => r.record.exerciseId).filter((id): id is Types.ObjectId => !!id),
        [...new Set(records.map((r) => normalizeExerciseName(r.record.exerciseName)))],
      ),
    ]);
    const fromWorkout = new Map(
      workouts.map((w) => [String(w._id), new Map(w.exercises.map((e) => [normalizeExerciseName(e.name), e.muscleGroup]))]),
    );
    const totals = new Map<string, number>();
    for (const { record, workoutId } of records) {
      const name = normalizeExerciseName(record.exerciseName);
      const group =
        (record.exerciseId && index.byId.get(String(record.exerciseId))) ||
        (workoutId && fromWorkout.get(workoutId)?.get(name)) ||
        index.byName.get(name) ||
        'Outros';
      totals.set(group, (totals.get(group) ?? 0) + weeklySetWeight(record));
    }
    const muscles = [...totals.entries()]
      .map(([muscleGroup, sets]) => ({ muscleGroup, sets, status: weeklySetsStatus(sets) }))
      .sort((a, b) => b.sets - a.sets || a.muscleGroup.localeCompare(b.muscleGroup));
    return {
      weekStart: saoPauloDayKey(start),
      weekEnd: saoPauloDayKey(end),
      target: WEEKLY_SETS_TARGET,
      muscles,
    };
  }
}
