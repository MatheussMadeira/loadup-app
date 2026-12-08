import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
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
import { Workout, WorkoutDocument } from '../workouts/workout.schema';
import type { SessionProgramContext, SessionRatings } from './schemas/training-session.schema';
import { NotificationService } from '../notification/notification.service';
import { AnySeriesType, isWorkSet, normalizeSeriesType } from '../common/series/series-type';

export type RepRangeAlertType = 'exceeded' | 'below_min';

export interface RepRangeAlert {
  alertType: RepRangeAlertType;
  exerciseName: string;
  repsMin: number;
  repsMax: number;
  /** A notificação do app com este alerta: o front marca como lida depois de mostrar. */
  notificationId?: string;
}

/** completedAt da série: o do aparelho, se válido e não futuro; senão agora. */
export function recordCompletedAt(value: string | undefined, now = new Date()): Date {
  const at = value ? new Date(value) : null;
  return at && !Number.isNaN(at.getTime()) && at.getTime() <= now.getTime() ? at : now;
}

export interface SessionCompletedEvent {
  userId: string;
  sessionId: string;
  dayOfWeek: string;
  records: SessionRecord[];
  /** Modo programa: o treino da sessão (as sugestões vão para ele, não para a ficha). */
  workoutId?: string | null;
}

/** Exercício planejado, da ficha semanal ou do treino do programa. */
type PlannedExercise = { name: string; series: any[] };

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
    @InjectModel(Workout.name)
    private readonly workoutModel: Model<WorkoutDocument>,
    private readonly notificationService: NotificationService,
  ) {}

  private readonly logger = new Logger(TrainingSessionService.name);

  /**
   * Exercícios planejados para a sessão: os do treino (modo programa) ou os
   * do dia da ficha semanal. É contra eles que a faixa de repetições é checada.
   */
  private async plannedExercises(userId: string, session: { workoutId?: Types.ObjectId | null; dayOfWeek?: string }): Promise<PlannedExercise[] | null> {
    if (session.workoutId) {
      const workout = await this.workoutModel
        .findOne({ _id: session.workoutId, userId: toObjectId(userId) })
        .lean()
        .exec();
      return workout ? (workout.exercises as PlannedExercise[]) : null;
    }
    if (!session.dayOfWeek) return null;
    const sheet = await this.trainingSheetModel
      .findOne({ userId: toObjectId(userId) })
      .lean()
      .exec();
    const day = sheet?.days.find((d: any) => d.dayOfWeek === session.dayOfWeek);
    return day ? (day.exercises as PlannedExercise[]) : null;
  }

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
    const planned = await this.plannedExercises(userId, session);
    if (!planned) return null;

    const exercise = planned.find((ex: any) => ex.name === exerciseName);
    if (!exercise) return null;

    const workingSeries: Array<{ order: number; repsMin: number; repsMax: number }> = exercise.series
      .filter((s: any) => isWorkSet(s.type))
      .map((s: any) => ({ order: s.order, ...this.normalizeSeries(s) }));

    if (workingSeries.length === 0) return null;

    const sessionWorkingRecords = (session.records as any[]).filter(
      (r: any) => r.exerciseName === exerciseName && isWorkSet(r.seriesType),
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
      seriesType: AnySeriesType;
      seriesOrder: number;
      weight?: number;
      repsCompleted?: number;
      durationSec?: number;
      distanceM?: number;
      rirActual?: number;
      side?: 'left' | 'right' | null;
      completedAt?: string;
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
      seriesType: normalizeSeriesType(payload.seriesType) ?? payload.seriesType,
      seriesOrder: payload.seriesOrder,
      ...optional('weight'),
      ...optional('repsCompleted'),
      ...optional('durationSec'),
      ...optional('distanceM'),
      ...optional('rirActual'),
      ...(payload.side !== undefined && { side: payload.side }),
      // Relógio do aparelho (a série pode chegar pela fila depois), nunca no futuro.
      completedAt: recordCompletedAt(payload.completedAt),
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
    const analyzable = isWorkSet(payload.seriesType) && isLoadSet(payload);
    const repRangeAlert = analyzable
      ? await this.checkRepRangeAlert(userId, saved, payload.exerciseName)
      : null;

    const plateauAlert = analyzable
      ? await this.plateauService.checkExerciseOnRecord(userId, payload.exerciseName, record.exerciseId)
      : null;

    return { session: saved, repRangeAlert, plateauAlert, duplicate: false };
  }

  async updateSessionRecord(
    userId: string,
    sessionId: string,
    recordId: string | { clientId: string },
    payload: {
      weight?: number;
      repsCompleted?: number;
      restTime?: number;
      durationSec?: number;
      distanceM?: number;
    },
  ) {
    const session = await this.getTrainingSession(userId, sessionId);
    // Pelo _id ou pelo clientId do aparelho: a edição feita offline, na fila,
    // só conhece o clientId da série (o _id nasce no servidor).
    const record = (session.records as any[]).find((r: any) =>
      typeof recordId === 'string' ? r._id?.toString() === recordId : r.clientId === recordId.clientId,
    );
    if (!record) {
      throw new NotFoundException('Record not found');
    }
    // A edição não troca o tipo da série: tempo só numa série por tempo,
    // distância só numa por distância.
    if (payload.durationSec !== undefined && typeof record.durationSec !== 'number') {
      throw new BadRequestException({ message: 'Essa série não é por tempo', code: 'INVALID_RECORD_UPDATE' });
    }
    if (payload.distanceM !== undefined && typeof record.distanceM !== 'number') {
      throw new BadRequestException({ message: 'Essa série não é por distância', code: 'INVALID_RECORD_UPDATE' });
    }
    if (payload.durationSec !== undefined) record.durationSec = payload.durationSec;
    if (payload.distanceM !== undefined) record.distanceM = payload.distanceM;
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
    const planned = await this.plannedExercises(userId, session);
    if (!planned) return [];

    // Mesmo treino da vez anterior: o mesmo Workout no modo programa, o mesmo
    // dia da semana na ficha (workoutId null casa também com sessões antigas
    // sem o campo).
    const sameWorkout = session.workoutId
      ? { workoutId: session.workoutId }
      : { workoutId: null, dayOfWeek: session.dayOfWeek };
    const pastSessions = await this.trainingSessionModel
      .find({
        userId: toObjectId(userId),
        ...sameWorkout,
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

    for (const exercise of planned) {
      const workingSeries: Array<{ order: number; repsMin: number; repsMax: number }> = exercise.series
        .filter((s: any) => isWorkSet(s.type))
        .map((s: any) => ({ order: s.order, ...this.normalizeSeries(s) }));

      if (workingSeries.length === 0) continue;

      const currentRecords = (session.records as any[]).filter(
        (r: any) => r.exerciseName === exercise.name && isWorkSet(r.seriesType),
      );
      const prevRecords = ((prevSession.records as any[]) ?? []).filter(
        (r: any) => r.exerciseName === exercise.name && isWorkSet(r.seriesType),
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

  /**
   * Grava cada alerta também como notificação do app. Se a conclusão chegou
   * pela fila offline, ninguém viu o alerta na tela; a notificação fica no
   * sino. Falha aqui não pode derrubar a conclusão.
   */
  private async withNotifications(
    userId: string,
    sessionId: Types.ObjectId,
    alerts: RepRangeAlert[],
  ): Promise<RepRangeAlert[]> {
    if (alerts.length === 0) return alerts;
    try {
      const docs = await this.notificationService.createRepRange(userId, sessionId, alerts);
      return alerts.map((a, i) => ({ ...a, notificationId: docs[i]?._id?.toString() }));
    } catch (error) {
      this.logger.error('Falha ao gravar a notificação do alerta de faixa', error as Error);
      return alerts;
    }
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
    ratings?: SessionRatings,
  ): Promise<{ session: TrainingSessionDocument; repRangeAlerts: RepRangeAlert[] }> {
    const session = await this.getTrainingSession(userId, sessionId);

    // Reenvio (fila offline, resposta perdida): a sessão já está como pedida.
    // Devolve sem reprocessar alertas nem emitir session.completed de novo
    // (as notas, se vieram agora, ainda são gravadas).
    if (session.status === status) {
      if (ratings && Object.keys(ratings).length) {
        return { session: await this.updateRatings(userId, sessionId, ratings), repRangeAlerts: [] };
      }
      return { session, repRangeAlerts: [] };
    }
    if (ratings) this.mergeRatings(session, ratings);

    const endAt = this.resolveCompletedAt(session, clientCompletedAt);
    this.accumulateActiveTime(session, endAt);

    session.status = status;

    if (status === 'completed') {
      session.completedAt = endAt;
    }
    const saved = await session.save();

    let repRangeAlerts: RepRangeAlert[] = [];
    if (status === 'completed') {
      repRangeAlerts = await this.withNotifications(
        userId,
        saved._id,
        await this.runRepRangeMaxDetection(userId, saved),
      );
      this.eventEmitter.emit('session.completed', {
        userId,
        sessionId,
        dayOfWeek: session.dayOfWeek,
        records: saved.records,
        workoutId: saved.workoutId ? saved.workoutId.toString() : null,
      } satisfies SessionCompletedEvent);
    }

    return { session: saved, repRangeAlerts };
  }

  private mergeRatings(session: TrainingSessionDocument, ratings: SessionRatings) {
    // Campo a campo: session.ratings é um subdocumento, espalhar ele não copia os valores.
    const current = session.ratings as SessionRatings | undefined;
    const next: SessionRatings = {};
    (['effort', 'sleep', 'boxing'] as const).forEach((key) => {
      const value = ratings[key] ?? current?.[key];
      if (value !== undefined && value !== null) next[key] = value;
    });
    session.ratings = next;
    session.markModified('ratings');
  }

  /** Notas de esforço, sono e boxe (0–10); dá para mandar depois de concluir. */
  async updateRatings(userId: string, sessionId: string, ratings: SessionRatings) {
    const session = await this.getTrainingSession(userId, sessionId);
    this.mergeRatings(session, ratings);
    return session.save();
  }

  /**
   * Modo programa: a sessão de hoje com o treino escolhido. Uma sessão por
   * dia continua valendo (índice userId + date):
   * - sem sessão hoje: cria, sem precisar da ficha semanal;
   * - sessão de hoje sem séries (criada pelo /today ou com outro treino
   *   escolhido antes): passa a ser deste treino;
   * - já concluída: 409 ALREADY_TRAINED_TODAY;
   * - com séries de outro treino: 409 SESSION_IN_PROGRESS.
   * Um treino de ontem ainda em andamento (I14) continua sendo o de hoje.
   *
   * Fila offline: `clientId` torna o pedido idempotente (o reenvio do mesmo
   * início devolve a sessão como está, mesmo já com séries ou concluída) e
   * `day` é o dia em que o treino começou no aparelho, que pode ser anterior
   * ao dia em que a fila sincronizou.
   */
  async startWorkoutSession(
    userId: string,
    workout: { _id: Types.ObjectId; name: string },
    program: SessionProgramContext | null,
    options: { clientId?: string; day?: Date } = {},
  ): Promise<TrainingSessionDocument> {
    const today = getSaoPauloStartOfDayUtc(new Date());
    const day = options.day ?? today;
    if (options.clientId) {
      const replay = await this.trainingSessionModel
        .findOne({ userId: toObjectId(userId), startClientId: options.clientId })
        .exec();
      if (replay) return replay;
    }
    const ongoing =
      day.getTime() === today.getTime() ? await this.findOngoingFromPreviousDay(userId, today) : null;
    const existing =
      ongoing ??
      (await this.trainingSessionModel.findOne({ userId: toObjectId(userId), date: day }).exec());

    const assign = (session: TrainingSessionDocument) => {
      session.workoutId = workout._id;
      session.workoutName = workout.name;
      if (program) session.program = program;
      if (options.clientId) session.startClientId = options.clientId;
    };

    if (!existing) {
      const session = new this.trainingSessionModel({
        userId: toObjectId(userId),
        date: day,
        dayOfWeek: getDayOfWeek(day),
        status: 'partial',
        records: [],
      });
      assign(session);
      try {
        return await session.save();
      } catch (err) {
        // Dois toques ao mesmo tempo: o outro criou a sessão do dia.
        if ((err as { code?: number }).code !== 11000) throw err;
        return this.startWorkoutSession(userId, workout, program, options);
      }
    }
    if (existing.workoutId && String(existing.workoutId) === String(workout._id)) {
      return existing;
    }
    if (existing.status === 'completed') {
      throw new ConflictException({
        message: 'Você já concluiu um treino hoje',
        code: 'ALREADY_TRAINED_TODAY',
      });
    }
    if (existing.records.length > 0) {
      throw new ConflictException({
        message: 'Já há um treino com séries registradas hoje; conclua ou apague as séries antes de trocar',
        code: 'SESSION_IN_PROGRESS',
      });
    }
    assign(existing);
    if (existing.status === 'skipped') existing.status = 'partial';
    return existing.save();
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
