import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TrainingSession, TrainingSessionDocument } from './schemas/training-session.schema';
import { SessionRecord } from './schemas/session-record.schema';
import {
  TrainingSheet,
  TrainingSheetDocument,
} from '../training-sheet/schemas/training-sheet.schema';
import { PlateauAlert, PlateauAlertDocument } from '../plateau/schemas/plateau-alert.schema';
import { PlateauService } from '../plateau/plateau.service';
import { PlateauAlertItemDto } from '../plateau/dto/plateau-alert.dto';
import { getDayOfWeek, getSaoPauloStartOfDayUtc, parseSaoPauloDay } from '../common/utils/timezone.util';
import { toObjectId } from '../common/utils/object-id.util';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ExerciseCatalogService } from '../exercise-catalog/exercise-catalog.service';
import { isLoadSet } from './schemas/session-record.schema';

export type RepRangeAlertType = 'exceeded' | 'below_min';

export interface RepRangeAlert {
  alertType: RepRangeAlertType;
  exerciseName: string;
  repsMin: number;
  repsMax: number;
}

export interface SessionCompletedEvent {
  userId: string;
  sessionId: string;
  dayOfWeek: string;
  records: SessionRecord[];
}

/** Até quanto tempo depois do início um treino de ontem ainda é "o de hoje". */
const ONGOING_WINDOW_MS = 6 * 60 * 60 * 1000;

@Injectable()
export class TrainingSessionService {
  constructor(
    @InjectModel(TrainingSession.name)
    private readonly trainingSessionModel: Model<TrainingSessionDocument>,
    @InjectModel(TrainingSheet.name)
    private readonly trainingSheetModel: Model<TrainingSheetDocument>,
    @InjectModel(PlateauAlert.name)
    private readonly plateauAlertModel: Model<PlateauAlertDocument>,
    private readonly plateauService: PlateauService,
    private readonly eventEmitter: EventEmitter2,
    private readonly exerciseCatalog: ExerciseCatalogService,
  ) {}

  async createTrainingSession(userId: string, dateString?: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    // 'YYYY-MM-DD' é o dia de SP, não meia-noite UTC (I16: caía na véspera).
    const date = dateString ? parseSaoPauloDay(dateString) : getSaoPauloStartOfDayUtc(new Date());
    if (date > new Date()) {
      throw new BadRequestException('Future dates are not allowed');
    }
    const existing = await this.trainingSessionModel
      .findOne({ userId: toObjectId(userId), date })
      .exec();
    if (existing) {
      throw new ConflictException('Session already exists for this date');
    }
    const session = new this.trainingSessionModel({
      userId: toObjectId(userId),
      date,
      dayOfWeek: getDayOfWeek(date),
      status: 'partial',
      records: [],
    });
    return session.save();
  }

  async getTrainingSession(userId: string, sessionId: string) {
    const session = await this.trainingSessionModel
      .findOne({ _id: toObjectId(sessionId), userId: toObjectId(userId) })
      .exec();
    if (!session) {
      throw new NotFoundException('Session not found');
    }
    return session;
  }

  private normalizeSeries(s: any): { repsMin: number; repsMax: number } {
    const min = s.repsMin ?? s.reps ?? 1;
    const max = s.repsMax ?? s.reps ?? 1;
    return { repsMin: min, repsMax: max };
  }

  private async checkRepRangeAlert(
    userId: string,
    session: TrainingSessionDocument,
    exerciseName: string,
  ): Promise<RepRangeAlert | null> {
    if (!session.dayOfWeek) return null;

    const sheet = await this.trainingSheetModel
      .findOne({ userId: toObjectId(userId) })
      .lean()
      .exec();
    if (!sheet) return null;

    const day = sheet.days.find((d: any) => d.dayOfWeek === session.dayOfWeek);
    if (!day) return null;

    const exercise = day.exercises.find((ex: any) => ex.name === exerciseName);
    if (!exercise) return null;

    const workingSeries: Array<{ order: number; repsMin: number; repsMax: number }> = exercise.series
      .filter((s: any) => s.type === 'working')
      .map((s: any) => ({ order: s.order, ...this.normalizeSeries(s) }));

    if (workingSeries.length === 0) return null;

    const sessionWorkingRecords = (session.records as any[]).filter(
      (r: any) => r.exerciseName === exerciseName && r.seriesType === 'working',
    );

    // Fire as soon as a consistent signal shows up in 2 working series (or in
    // the only one, for single-series exercises) instead of waiting for every
    // working series of the exercise to be logged — otherwise the alert only
    // surfaces once the exercise (often the last one) is fully done, racing
    // with the end-of-workout completion flow.
    const alertThreshold = Math.min(2, workingSeries.length);

    const exceededCount = workingSeries.filter((ws) => {
      const record = sessionWorkingRecords.find((r: any) => r.seriesOrder === ws.order);
      return record && record.repsCompleted > ws.repsMax;
    }).length;

    if (exceededCount === alertThreshold) {
      const first = workingSeries[0];
      return { alertType: 'exceeded', exerciseName, repsMin: first.repsMin, repsMax: first.repsMax };
    }

    const belowCount = workingSeries.filter((ws) => {
      const record = sessionWorkingRecords.find((r: any) => r.seriesOrder === ws.order);
      return record && record.repsCompleted < ws.repsMin;
    }).length;

    if (belowCount === alertThreshold) {
      const first = workingSeries[0];
      return { alertType: 'below_min', exerciseName, repsMin: first.repsMin, repsMax: first.repsMax };
    }

    return null;
  }

  /**
   * Registra uma série. Com clientId, é idempotente: o $push só acontece se
   * nenhum record da sessão tiver esse clientId (um único updateOne, então
   * reenvios simultâneos também não duplicam). Um reenvio devolve a sessão
   * como está, com duplicate: true e sem recalcular alertas.
   */
  async addRecordToSession(
    userId: string,
    sessionId: string,
    payload: {
      clientId?: string;
      exerciseName: string;
      seriesType: 'warm-up' | 'adjustment' | 'working';
      seriesOrder: number;
      weight?: number;
      repsCompleted?: number;
      durationSec?: number;
      distanceM?: number;
      rirActual?: number;
      restTime: number;
    },
  ): Promise<{
    session: TrainingSessionDocument;
    repRangeAlert: RepRangeAlert | null;
    plateauAlert: PlateauAlertItemDto | null;
    duplicate: boolean;
  }> {
    const session = await this.getTrainingSession(userId, sessionId);
    if (session.status === 'skipped') {
      throw new ConflictException('Cannot record sets for a skipped session');
    }

    const optional = (key: 'weight' | 'repsCompleted' | 'durationSec' | 'distanceM' | 'rirActual') =>
      payload[key] !== undefined ? { [key]: payload[key] } : {};
    const record = {
      ...(payload.clientId && { clientId: payload.clientId }),
      exerciseName: payload.exerciseName,
      // Fase 2: o id vem do nome (catálogo ou personalizado); null se não casar.
      exerciseId: await this.exerciseCatalog.resolveId(userId, payload.exerciseName),
      seriesType: payload.seriesType,
      seriesOrder: payload.seriesOrder,
      ...optional('weight'),
      ...optional('repsCompleted'),
      ...optional('durationSec'),
      ...optional('distanceM'),
      ...optional('rirActual'),
      restTime: payload.restTime,
    };

    const filter: Record<string, unknown> = {
      _id: session._id,
      userId: toObjectId(userId),
      status: { $ne: 'skipped' },
    };
    if (payload.clientId) filter['records.clientId'] = { $ne: payload.clientId };

    const result = await this.trainingSessionModel
      .updateOne(filter, { $push: { records: record } }, { runValidators: true })
      .exec();
    const saved = await this.getTrainingSession(userId, sessionId);

    if (result.modifiedCount === 0) {
      if (saved.status === 'skipped') {
        throw new ConflictException('Cannot record sets for a skipped session');
      }
      return { session: saved, repRangeAlert: null, plateauAlert: null, duplicate: true };
    }

    // Alertas de faixa e de platô só fazem sentido para carga e repetições.
    const analyzable = payload.seriesType === 'working' && isLoadSet(payload);
    const repRangeAlert = analyzable
      ? await this.checkRepRangeAlert(userId, saved, payload.exerciseName)
      : null;

    const plateauAlert = analyzable
      ? await this.plateauService.checkExerciseOnRecord(userId, payload.exerciseName)
      : null;

    return { session: saved, repRangeAlert, plateauAlert, duplicate: false };
  }

  async updateSessionRecord(
    userId: string,
    sessionId: string,
    recordId: string,
    payload: { weight?: number; repsCompleted?: number; restTime?: number },
  ) {
    const session = await this.getTrainingSession(userId, sessionId);
    const record = (session.records as any[]).find((r: any) => r._id?.toString() === recordId);
    if (!record) {
      throw new NotFoundException('Record not found');
    }
    if (payload.weight !== undefined) {
      record.weight = payload.weight;
    }
    if (payload.repsCompleted !== undefined) {
      record.repsCompleted = payload.repsCompleted;
    }
    if (payload.restTime !== undefined) {
      record.restTime = payload.restTime;
    }
    return session.save();
  }

  async deleteSessionRecord(userId: string, sessionId: string, recordId: string) {
    const session = await this.getTrainingSession(userId, sessionId);
    const index = (session.records as any[]).findIndex((r: any) => r._id?.toString() === recordId);
    if (index === -1) {
      throw new NotFoundException('Record not found');
    }
    session.records.splice(index, 1);
    return session.save();
  }

  private async runRepRangeMaxDetection(
    userId: string,
    session: TrainingSessionDocument,
  ): Promise<RepRangeAlert[]> {
    const sheet = await this.trainingSheetModel
      .findOne({ userId: toObjectId(userId) })
      .lean()
      .exec();
    if (!sheet) return [];

    const day = sheet.days.find((d: any) => d.dayOfWeek === session.dayOfWeek);
    if (!day) return [];

    const pastSessions = await this.trainingSessionModel
      .find({
        userId: toObjectId(userId),
        dayOfWeek: session.dayOfWeek,
        status: 'completed',
        _id: { $ne: session._id },
      })
      .sort({ date: -1 })
      .limit(1)
      .lean()
      .exec();

    if (pastSessions.length === 0) return [];
    const prevSession = pastSessions[0];

    const alerts: RepRangeAlert[] = [];

    for (const exercise of day.exercises) {
      const workingSeries: Array<{ order: number; repsMin: number; repsMax: number }> = exercise.series
        .filter((s: any) => s.type === 'working')
        .map((s: any) => ({ order: s.order, ...this.normalizeSeries(s) }));

      if (workingSeries.length === 0) continue;

      const currentRecords = (session.records as any[]).filter(
        (r: any) => r.exerciseName === exercise.name && r.seriesType === 'working',
      );
      const prevRecords = ((prevSession.records as any[]) ?? []).filter(
        (r: any) => r.exerciseName === exercise.name && r.seriesType === 'working',
      );

      if (currentRecords.length < workingSeries.length || prevRecords.length < workingSeries.length) {
        continue;
      }

      const allAtMaxCurrent = workingSeries.every((ws) => {
        const r = currentRecords.find((rec: any) => rec.seriesOrder === ws.order);
        return r && r.repsCompleted >= ws.repsMax;
      });

      const allAtMaxPrev = workingSeries.every((ws) => {
        const r = prevRecords.find((rec: any) => rec.seriesOrder === ws.order);
        return r && r.repsCompleted >= ws.repsMax;
      });

      if (allAtMaxCurrent && allAtMaxPrev) {
        const first = workingSeries[0];
        alerts.push({
          alertType: 'exceeded',
          exerciseName: exercise.name,
          repsMin: first.repsMin,
          repsMax: first.repsMax,
        });

        await this.plateauAlertModel
          .findOneAndUpdate(
            { userId: toObjectId(userId), exerciseName: exercise.name, alertType: 'rep-range-max' },
            {
              $set: {
                dayOfWeek: session.dayOfWeek,
                suggestion: `Você atingiu o máximo de ${first.repsMax} reps em todas as séries por 2 treinos consecutivos. Considere aumentar o peso.`,
                sessionCount: 2,
                active: true,
                resolvedAt: null,
              },
              $setOnInsert: { detectedAt: new Date() },
            },
            { upsert: true, new: true },
          )
          .exec();
      }
    }

    return alerts;
  }

  private accumulateActiveTime(session: TrainingSessionDocument, endAt: Date = new Date()) {
    if (session.status === 'active' && session.lastResumedAt) {
      const elapsedSeconds = Math.floor(
        (endAt.getTime() - session.lastResumedAt.getTime()) / 1000,
      );
      session.activeSeconds = (session.activeSeconds ?? 0) + Math.max(0, elapsedSeconds);
      session.lastResumedAt = undefined;
    }
  }

  /** Horário do aparelho, limitado ao intervalo [último resume ou início, agora]. */
  private resolveCompletedAt(session: TrainingSessionDocument, clientValue?: string): Date {
    const now = new Date();
    if (!clientValue) return now;
    const requested = new Date(clientValue);
    const floor = session.lastResumedAt ?? session.startedAt;
    if (requested.getTime() > now.getTime()) return now;
    if (floor && requested.getTime() < floor.getTime()) return floor;
    return requested;
  }

  async startSession(userId: string, sessionId: string) {
    const session = await this.getTrainingSession(userId, sessionId);
    if (session.status === 'completed' || session.status === 'skipped') {
      throw new ConflictException('Cannot start a finished session');
    }
    if (session.status !== 'active') {
      session.status = 'active';
      session.lastResumedAt = new Date();
      if (!session.startedAt) {
        session.startedAt = new Date();
      }
      await session.save();
    }
    return session;
  }

  async pauseSession(userId: string, sessionId: string) {
    const session = await this.getTrainingSession(userId, sessionId);
    if (session.status === 'active') {
      this.accumulateActiveTime(session);
      session.status = 'partial';
      await session.save();
    }
    return session;
  }

  async completeSession(
    userId: string,
    sessionId: string,
    status: 'completed' | 'skipped',
    clientCompletedAt?: string,
  ): Promise<{ session: TrainingSessionDocument; repRangeAlerts: RepRangeAlert[] }> {
    const session = await this.getTrainingSession(userId, sessionId);

    // Reenvio (fila offline, resposta perdida): a sessão já está como pedida.
    // Devolve sem reprocessar alertas nem emitir session.completed de novo.
    if (session.status === status) {
      return { session, repRangeAlerts: [] };
    }

    const endAt = this.resolveCompletedAt(session, clientCompletedAt);
    this.accumulateActiveTime(session, endAt);

    session.status = status;

    if (status === 'completed') {
      session.completedAt = endAt;
    }
    const saved = await session.save();

    let repRangeAlerts: RepRangeAlert[] = [];
    if (status === 'completed') {
      repRangeAlerts = await this.runRepRangeMaxDetection(userId, saved);
      this.eventEmitter.emit('session.completed', {
        userId,
        sessionId,
        dayOfWeek: session.dayOfWeek,
        records: saved.records,
      } satisfies SessionCompletedEvent);
    }

    return { session: saved, repRangeAlerts };
  }

  /**
   * Treino que atravessa a meia-noite (I14): se há uma sessão de um dia
   * anterior iniciada há menos de ONGOING_WINDOW_MS e ainda em andamento
   * (ativa ou pausada), /today continua devolvendo ela. Sem isso, o primeiro
   * refetch depois das 00h criava a sessão do dia seguinte, as séries
   * restantes iam para ela e a de ontem ficava "active" para sempre. A sessão
   * continua contando no dia em que começou.
   */
  private async findOngoingFromPreviousDay(userId: string, today: Date) {
    return this.trainingSessionModel
      .findOne({
        userId: toObjectId(userId),
        date: { $lt: today },
        status: { $in: ['active', 'partial'] },
        startedAt: { $gte: new Date(Date.now() - ONGOING_WINDOW_MS) },
      })
      .sort({ startedAt: -1 })
      .exec();
  }

  async getTodaySession(userId: string) {
    const date = getSaoPauloStartOfDayUtc(new Date());
    const ongoing = await this.findOngoingFromPreviousDay(userId, date);
    if (ongoing) return ongoing;
    let session = await this.trainingSessionModel
      .findOne({ userId: toObjectId(userId), date })
      .exec();
    if (!session) {
      session = await this.createTrainingSession(userId, new Date().toISOString());
    }
    return session;
  }
}
