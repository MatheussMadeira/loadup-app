import { weekStreak } from './week-streak';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { compareAsc, formatISO } from 'date-fns';
import {
  TrainingSheet,
  TrainingSheetDocument,
} from '../training-sheet/schemas/training-sheet.schema';
import {
  TrainingSession,
  TrainingSessionDocument,
} from '../training-session/schemas/training-session.schema';
import { isLoadSet } from '../training-session/schemas/session-record.schema';
import {
  convertToSaoPauloISOString,
  getSaoPauloStartOfDayUtc,
  parseSaoPauloDay,
} from '../common/utils/timezone.util';
import { toObjectId } from '../common/utils/object-id.util';
import { escapeRegex } from '../common/utils/regex.util';
import { exerciseRef, ExerciseRef, isSameExercise } from '../common/utils/exercise-match.util';
import { ExerciseCatalogService } from '../exercise-catalog/exercise-catalog.service';
import { isSameSeriesType, isWorkSet, normalizeSeriesType, sameTypeValues } from '../common/series/series-type';

type SetLike = { weight: number; repsCompleted: number };

/** Mais carga ganha; no empate, mais repetições. */
const heavier = (a: SetLike, b: SetLike) =>
  a.weight > b.weight || (a.weight === b.weight && a.repsCompleted > b.repsCompleted);

/** Filtro Mongo pelo nome do exercício, do mesmo jeito que normalizeLabel compara. */
const exerciseNameRegex = (name: string) => new RegExp(`^\\s*${escapeRegex(name.trim())}\\s*$`, 'i');

@Injectable()
export class ProgressionService {
  constructor(
    @InjectModel(TrainingSession.name)
    private readonly trainingSessionModel: Model<TrainingSessionDocument>,
    @InjectModel(TrainingSheet.name)
    private readonly trainingSheetModel: Model<TrainingSheetDocument>,
    private readonly exerciseCatalog: ExerciseCatalogService,
  ) {}

  /** Fase 2: o exercício pelo id resolvido do nome, com o nome como reserva. */
  private async refFor(userId: string, exerciseName: string): Promise<ExerciseRef> {
    return exerciseRef(await this.exerciseCatalog.resolveId(userId, exerciseName), exerciseName);
  }

  /** Filtro Mongo: séries com este exerciseId ou, sem id, com este nome. */
  private recordMatch(ref: ExerciseRef, exerciseName: string) {
    const byName = { exerciseName: exerciseNameRegex(exerciseName) };
    return ref.id ? { $or: [{ exerciseId: ref.id }, byName] } : byName;
  }

  private normalizeLabel(label: string) {
    return label.trim().toLowerCase();
  }

  private async getExerciseMetadata(userId: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      return new Map<string, string>();
    }
    const map = new Map<string, string>();
    sheet.days.forEach((day) => {
      day.exercises.forEach((exercise) => {
        map.set(this.normalizeLabel(exercise.name), exercise.muscleGroup);
      });
    });
    return map;
  }

  private mapTrend(
    current: { weight: number; repsCompleted: number },
    previous?: { weight: number; repsCompleted: number },
  ) {
    if (!previous) {
      return null;
    }
    if (
      current.weight > previous.weight ||
      (current.weight === previous.weight && current.repsCompleted > previous.repsCompleted)
    ) {
      return 'improvement';
    }
    if (current.weight === previous.weight && current.repsCompleted === previous.repsCompleted) {
      return 'maintained';
    }
    return 'decline';
  }

  async getExerciseProgression(
    userId: string,
    exerciseName: string,
    dateFrom?: string,
    dateTo?: string,
  ) {
    const normalizedName = this.normalizeLabel(exerciseName);
    const ref = await this.refFor(userId, exerciseName);
    const query: any = { userId: toObjectId(userId), status: { $ne: 'skipped' } };
    if (dateFrom) {
      query.date = { ...query.date, $gte: parseSaoPauloDay(dateFrom, 'dateFrom') };
    }
    if (dateTo) {
      query.date = { ...query.date, $lte: parseSaoPauloDay(dateTo, 'dateTo') };
    }
    const sessions = await this.trainingSessionModel.find(query).sort({ date: -1 }).exec();
    const matched: Array<{
      sessionDate: string;
      seriesType: string;
      weight: number;
      repsCompleted: number;
    }> = [];
    sessions.forEach((session) => {
      session.records
        .filter(isLoadSet)
        .filter((record) => isSameExercise(record, ref))
        .forEach((record) => {
          matched.push({
            sessionDate: formatISO(session.date),
            seriesType: normalizeSeriesType(record.seriesType) ?? record.seriesType,
            weight: record.weight,
            repsCompleted: record.repsCompleted,
          });
        });
    });
    if (matched.length === 0) {
      throw new NotFoundException('No records found for this exercise');
    }
    const personalRecord = matched.reduce((best, current) => {
      if (!best) {
        return current;
      }
      if (current.weight > best.weight) {
        return current;
      }
      if (current.weight === best.weight && current.repsCompleted > best.repsCompleted) {
        return current;
      }
      return best;
    }, matched[0]);
    // M4: a tendência compara cada série com a melhor série do MESMO tipo na
    // sessão anterior em que esse tipo apareceu. Antes comparava com a série
    // vizinha na lista, misturando aquecimento com trabalho e séries do mesmo
    // treino, e gerava "decline" falso.
    const ascending = matched.sort((a, b) => compareAsc(new Date(a.sessionDate), new Date(b.sessionDate)));
    const bestByType = new Map<string, { sessionDate: string; best: SetLike }>();
    const previousBestByType = new Map<string, SetLike | undefined>();
    const records = ascending
      .map((record) => {
        const last = bestByType.get(record.seriesType);
        if (last && last.sessionDate !== record.sessionDate) {
          previousBestByType.set(record.seriesType, last.best);
        }
        const previous = previousBestByType.get(record.seriesType);
        if (!last || last.sessionDate !== record.sessionDate) {
          bestByType.set(record.seriesType, { sessionDate: record.sessionDate, best: record });
        } else if (heavier(record, last.best)) {
          last.best = record;
        }
        return { ...record, trend: this.mapTrend(record, previous) };
      })
      .reverse();
    const muscleGroupMap = await this.getExerciseMetadata(userId);
    return {
      exerciseName,
      muscleGroup: muscleGroupMap.get(normalizedName) || 'unknown',
      totalSessions: new Set(records.map((item) => item.sessionDate)).size,
      firstRecordedDate: records[records.length - 1].sessionDate,
      lastRecordedDate: records[0].sessionDate,
      personalRecord: {
        weight: personalRecord.weight,
        reps: personalRecord.repsCompleted,
        date: personalRecord.sessionDate,
        seriesType: personalRecord.seriesType,
      },
      records,
    };
  }

  async getProgressionSummary(userId: string) {
    const sessions = await this.trainingSessionModel
      .find({ userId: toObjectId(userId), status: 'completed' })
      .sort({ date: -1 })
      .exec();
    if (!sessions.length) {
      return {
        totalSessionsRecorded: 0,
        totalExercisesLogged: 0,
        lastSessionDate: null,
        workoutStreak: { currentDays: 0, longestStreak: 0, currentWeeks: 0, longestWeeks: 0 },
        topExercises: [],
      };
    }
    const records = sessions.flatMap((session) =>
      session.records.map((record) => ({ session, record })),
    );
    const topExercisesMap = new Map<
      string,
      { totalRecords: number; latestWeight: number; maxWeight: number }
    >();
    records.forEach(({ record }) => {
      if (!isLoadSet(record)) return;
      const key = record.exerciseName;
      const existing = topExercisesMap.get(key) || {
        totalRecords: 0,
        latestWeight: 0,
        maxWeight: 0,
      };
      existing.totalRecords += 1;
      existing.latestWeight = record.weight;
      existing.maxWeight = Math.max(existing.maxWeight, record.weight);
      topExercisesMap.set(key, existing);
    });
    const topExercises = Array.from(topExercisesMap.entries())
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.totalRecords - a.totalRecords)
      .slice(0, 5);
    const streaks = sessions
      .map((session) => ({
        date: getSaoPauloStartOfDayUtc(session.date).getTime(),
        status: session.status,
      }))
      .sort((a, b) => b.date - a.date);
    let currentDays = 0;
    let longestStreak = 0;
    let previousDay = getSaoPauloStartOfDayUtc(new Date()).getTime();
    streaks.forEach((session) => {
      const diff = previousDay - session.date;
      const sameDay = diff === 0;
      if (!sameDay && diff > 86400000) {
        return;
      }
      if (session.status === 'completed') {
        currentDays += 1;
        longestStreak = Math.max(longestStreak, currentDays);
      } else if (session.status === 'skipped') {
        currentDays = 0;
      }
      previousDay = session.date;
    });
    return {
      totalSessionsRecorded: sessions.length,
      totalExercisesLogged: records.length,
      lastSessionDate: formatISO(sessions[0].date),
      workoutStreak: {
        // Em dias (legado, para o front antigo) e, desde o M5, em semanas.
        currentDays,
        longestStreak,
        ...weekStreak(sessions.map((s) => s.date)),
      },
      topExercises,
    };
  }

  async getProgressionChart(userId: string, exerciseName: string, seriesType?: string, limit = 30) {
    if (!Number.isInteger(limit) || limit < 1 || limit > 365) {
      throw new BadRequestException('limit deve ser um inteiro entre 1 e 365');
    }
    const ref = await this.refFor(userId, exerciseName);
    // M6: o limit vale para as sessões em que ESTE exercício aparece (e do
    // tipo pedido). Antes cortava as últimas N sessões de qualquer treino, e
    // um exercício feito uma vez por semana sumia do gráfico.
    const sessions = await this.trainingSessionModel
      .find({
        userId: toObjectId(userId),
        status: 'completed',
        records: {
          $elemMatch: {
            ...this.recordMatch(ref, exerciseName),
            ...(seriesType ? { seriesType: { $in: sameTypeValues(seriesType) } } : {}),
          },
        },
      })
      .sort({ date: -1 })
      .limit(limit)
      .exec();
    const chartData = sessions
      .flatMap((session) =>
        session.records
          .filter((record) => {
            const matchesName = isSameExercise(record, ref);
            const matchesType = seriesType ? isSameSeriesType(record.seriesType, seriesType) : true;
            return matchesName && matchesType;
          })
          .filter(isLoadSet)
          .map((record) => ({
            date: formatISO(session.date),
            weight: record.weight,
            reps: record.repsCompleted,
            sessionCount: 1,
          })),
      )
      .sort((a, b) => compareAsc(new Date(a.date), new Date(b.date)));
    if (!chartData.length) {
      throw new NotFoundException('No chart data found for this exercise');
    }
    const weights = chartData.map((item) => item.weight);
    const reps = chartData.map((item) => item.reps);
    return {
      exerciseName,
      seriesType: seriesType || null,
      chartData,
      statistics: {
        averageWeight: weights.reduce((a, b) => a + b, 0) / weights.length,
        maxWeight: Math.max(...weights),
        minWeight: Math.min(...weights),
        averageReps: reps.reduce((a, b) => a + b, 0) / reps.length,
        maxReps: Math.max(...reps),
      },
    };
  }

  async getBodyPartProgression(userId: string, muscleGroup: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const exerciseMap = new Map<string, string>();
    sheet.days.forEach((day) => {
      day.exercises.forEach((exercise) => {
        if (exercise.muscleGroup.toLowerCase() === muscleGroup.toLowerCase()) {
          exerciseMap.set(exercise.name.toLowerCase(), exercise.name);
        }
      });
    });
    // I19: sessões em ordem de data, uma contagem por sessão (não por série)
    // e volume/cargas só das séries de trabalho.
    const sessions = await this.trainingSessionModel
      .find({ userId: toObjectId(userId), status: 'completed' })
      .sort({ date: 1 })
      .exec();
    const byExercise = new Map<
      string,
      {
        name: string;
        sessions: Set<number>;
        totalVolume: number;
        maxWeight: number;
        currentWeight: number;
        lastRecorded: string;
      }
    >();
    sessions.forEach((session) => {
      session.records.forEach((record) => {
        const key = record.exerciseName.toLowerCase();
        if (!exerciseMap.has(key) || !isWorkSet(record.seriesType) || !isLoadSet(record)) return;
        const name = exerciseMap.get(key) ?? record.exerciseName;
        const entry = byExercise.get(name) ?? {
          name,
          sessions: new Set<number>(),
          totalVolume: 0,
          maxWeight: 0,
          currentWeight: 0,
          lastRecorded: '',
        };
        const day = session.date.getTime();
        if (!entry.sessions.has(day)) {
          // primeira série desta sessão: ela vira a sessão mais recente
          entry.sessions.add(day);
          entry.currentWeight = 0;
          entry.lastRecorded = convertToSaoPauloISOString(session.date);
        }
        entry.totalVolume += record.weight * record.repsCompleted;
        entry.maxWeight = Math.max(entry.maxWeight, record.weight);
        entry.currentWeight = Math.max(entry.currentWeight, record.weight);
        byExercise.set(name, entry);
      });
    });
    if (!byExercise.size) {
      throw new NotFoundException('No body-part progression found');
    }
    const exercises = [...byExercise.values()].map((item) => ({
      name: item.name,
      sessionCount: item.sessions.size,
      totalVolume: item.totalVolume,
      maxWeight: item.maxWeight,
      currentWeight: item.currentWeight,
      lastRecorded: item.lastRecorded,
    }));
    const totalVolume = exercises.reduce((sum, item) => sum + item.totalVolume, 0);
    return {
      muscleGroup,
      exercisesTracked: exercises.length,
      exercises,
      totalVolume: {
        value: totalVolume,
        unit: 'kg',
        calculatedAs: 'sum of (weight x reps) of working sets across all sessions',
      },
    };
  }
}
