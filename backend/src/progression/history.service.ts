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
import { isWorkSet, normalizeSeriesType } from '../common/series/series-type';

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
   * getProgress: por sessão, a melhor série (mais carga; no empate, mais
   * reps), o volume (kg × reps) e, nas séries de tempo/distância, o maior
   * tempo e a distância total. Casa pelo exerciseId e, para registros sem
   * id, pelo nome.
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
    const points = sessions
      .map((session) => {
        const records = ((session.records ?? []) as LeanRecord[]).filter((r) => isSameExercise(r, ref));
        if (!records.length) return null;
        let best: { weight: number; reps: number } | null = null;
        let volume = 0;
        let maxDurationSec: number | null = null;
        let totalDistanceM: number | null = null;
        for (const r of records) {
          if (typeof r.weight === 'number' && typeof r.repsCompleted === 'number') {
            if (isWorkSet(r.seriesType)) volume += r.weight * r.repsCompleted;
            if (!best || r.weight > best.weight || (r.weight === best.weight && r.repsCompleted > best.reps)) {
              best = { weight: r.weight, reps: r.repsCompleted };
            }
          }
          if (typeof r.durationSec === 'number') maxDurationSec = Math.max(maxDurationSec ?? 0, r.durationSec);
          if (typeof r.distanceM === 'number') totalDistanceM = (totalDistanceM ?? 0) + r.distanceM;
        }
        if (
          best &&
          (!personalRecord ||
            best.weight > personalRecord.weight ||
            (best.weight === personalRecord.weight && best.reps > personalRecord.reps))
        ) {
          personalRecord = { ...best, date: session.date };
        }
        return {
          sessionId: session._id,
          date: session.date,
          day: saoPauloDayKey(session.date),
          workoutName: session.workoutName ?? null,
          deload: session.program?.deload ?? false,
          sets: records.length,
          bestSet: best,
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
      sessions: points,
    };
  }
}
