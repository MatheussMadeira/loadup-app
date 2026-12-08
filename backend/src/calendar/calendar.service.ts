import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  TrainingSheet,
  TrainingSheetDocument,
} from '../training-sheet/schemas/training-sheet.schema';
import {
  TrainingSession,
  TrainingSessionDocument,
} from '../training-session/schemas/training-session.schema';
import {
  addSaoPauloDays,
  convertToSaoPauloISOString,
  getDayOfWeek,
  getSaoPauloStartOfDayUtc,
  parseSaoPauloDay,
  saoPauloDayKey,
  saoPauloMonthDays,
} from '../common/utils/timezone.util';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
import { toObjectId } from '../common/utils/object-id.util';
import { TrainingSessionService } from '../training-session/training-session.service';

@Injectable()
export class CalendarService {
  constructor(
    @InjectModel(TrainingSheet.name)
    private readonly trainingSheetModel: Model<TrainingSheetDocument>,
    @InjectModel(TrainingSession.name)
    private readonly trainingSessionModel: Model<TrainingSessionDocument>,
    private readonly trainingSessionService: TrainingSessionService,
  ) {}

  private getDay(sheet: TrainingSheetDocument, dayOfWeek: string) {
    const day = sheet.days.find((d) => d.dayOfWeek === dayOfWeek);
    if (!day) {
      throw new NotFoundException('Day not found');
    }
    return day;
  }

  private getSessionStatus(session: TrainingSessionDocument | undefined) {
    if (!session) {
      return null;
    }
    if (session.status === 'completed') {
      return 'recorded';
    }
    if (session.status === 'skipped') {
      return 'skipped';
    }
    return 'pending';
  }

  async getTodayView(userId: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const date = getSaoPauloStartOfDayUtc(new Date());
    const dayOfWeek = getDayOfWeek(date);
    const dayData = this.getDay(sheet, dayOfWeek);
    const session = await this.trainingSessionModel
      .findOne({ userId: toObjectId(userId), date })
      .exec();
    return {
      date: convertToSaoPauloISOString(date),
      dayOfWeek,
      plannedWorkout:
        dayData.status === 'training'
          ? {
              status: dayData.status,
              exercises: dayData.exercises.map((ex) => ({
                name: ex.name,
                muscleGroup: ex.muscleGroup,
                series: ex.series.map((series) => ({
                  type: series.type,
                  repsMin: series.repsMin,
                  repsMax: series.repsMax,
                  order: series.order,
                })),
              })),
            }
          : null,
      recordedSession: session
        ? {
            _id: session._id.toString(),
            status: session.status,
            recordCount: session.records.length,
          }
        : null,
    };
  }

  async getMonthlyView(userId: string, year: number, month: number) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    // Dias do mês no calendário de SP (I15: antes, new Date(ano, mês, 1) no
    // fuso do servidor UTC deslocava o mês inteiro um dia para trás).
    const days = saoPauloMonthDays(year, month);
    const sessions = await this.trainingSessionModel
      .find({
        userId: toObjectId(userId),
        date: { $gte: days[0], $lte: days[days.length - 1] },
      })
      .exec();
    const sessionByDate = new Map<string, TrainingSessionDocument>();
    sessions.forEach((session) => {
      sessionByDate.set(saoPauloDayKey(session.date), session);
    });
    return {
      year,
      month,
      monthName: MONTH_NAMES[month - 1],
      days: days.map((date) => {
        const dayOfWeek = getDayOfWeek(date);
        const dayData = this.getDay(sheet, dayOfWeek);
        const session = sessionByDate.get(saoPauloDayKey(date));
        return {
          date: convertToSaoPauloISOString(date),
          dayOfWeek,
          plannedStatus: dayData.status,
          sessionStatus: this.getSessionStatus(session),
          hasWorkout: dayData.status === 'training',
          exerciseCount: dayData.exercises.length,
        };
      }),
    };
  }

  async getDayDetails(userId: string, dateString: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const date = parseSaoPauloDay(dateString);
    const dayOfWeek = getDayOfWeek(date);
    const dayData = this.getDay(sheet, dayOfWeek);
    const session = await this.trainingSessionModel
      .findOne({ userId: toObjectId(userId), date })
      .exec();
    return {
      date: convertToSaoPauloISOString(date),
      dayOfWeek,
      plannedWorkout:
        dayData.status === 'training'
          ? {
              status: dayData.status,
              exercises: dayData.exercises.map((ex) => ({
                _id: ex._id,
                name: ex.name,
                muscleGroup: ex.muscleGroup,
                series: ex.series.map((series) => ({
                  type: series.type,
                  repsMin: series.repsMin,
                  repsMax: series.repsMax,
                  order: series.order,
                })),
              })),
            }
          : null,
      recordedSession: session
        ? {
            _id: session._id.toString(),
            status: session.status,
            activeSeconds: session.activeSeconds,
            records: [...session.records]
              .sort((a, b) => a.seriesOrder - b.seriesOrder)
              .map((record) => ({
                exerciseName: record.exerciseName,
                seriesType: record.seriesType,
                seriesOrder: record.seriesOrder,
                weight: record.weight,
                repsCompleted: record.repsCompleted,
                restTime: record.restTime,
              })),
          }
        : null,
    };
  }

  async getWeeklyView(userId: string, dateString?: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const date = dateString ? parseSaoPauloDay(dateString) : getSaoPauloStartOfDayUtc(new Date());
    const dayOfWeek = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ].indexOf(getDayOfWeek(date));
    const monday = addSaoPauloDays(date, dayOfWeek === 0 ? -6 : 1 - dayOfWeek);
    const weekDays = Array.from({ length: 7 }).map((_, index) => addSaoPauloDays(monday, index));
    const sessions = await this.trainingSessionModel
      .find({
        userId: toObjectId(userId),
        date: { $gte: weekDays[0], $lte: weekDays[6] },
      })
      .exec();
    const sessionByDate = new Map<string, TrainingSessionDocument>();
    sessions.forEach((session) => {
      sessionByDate.set(saoPauloDayKey(session.date), session);
    });
    return {
      weekStart: convertToSaoPauloISOString(weekDays[0]),
      weekEnd: convertToSaoPauloISOString(weekDays[6]),
      days: weekDays.map((dateItem) => {
        const dayOfWeekName = getDayOfWeek(dateItem);
        const dayData = this.getDay(sheet, dayOfWeekName);
        const session = sessionByDate.get(saoPauloDayKey(dateItem));
        return {
          date: convertToSaoPauloISOString(dateItem),
          dayOfWeek: dayOfWeekName,
          plannedStatus: dayData.status,
          sessionStatus: this.getSessionStatus(session),
          exerciseCount: dayData.exercises.length,
        };
      }),
    };
  }

  async markDayStatus(
    userId: string,
    dateString: string,
    action: 'completed' | 'skipped' | 'reset',
  ) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const date = parseSaoPauloDay(dateString);
    const dayOfWeek = getDayOfWeek(date);
    this.getDay(sheet, dayOfWeek);
    let session = await this.trainingSessionModel
      .findOne({ userId: toObjectId(userId), date })
      .exec();
    if (!session) {
      session = new this.trainingSessionModel({
        userId: toObjectId(userId),
        date,
        dayOfWeek,
        status: 'partial',
        records: [],
      });
    }
    let savedSession: TrainingSessionDocument;
    if (action === 'completed' || action === 'skipped') {
      // M7: mesmo caminho da conclusão pelo treino. Antes o calendário só
      // trocava o status: não gravava completedAt nem disparava
      // session.completed (platô, sugestões). completeSession é idempotente.
      if (session.isNew) await session.save();
      const { session: done } = await this.trainingSessionService.completeSession(
        userId,
        session._id.toString(),
        action,
      );
      savedSession = done;
    } else if (action === 'reset') {
      session.status = 'partial';
      session.completedAt = undefined;
      savedSession = await session.save();
    } else {
      throw new BadRequestException('Invalid action');
    }
    const sessionStatus =
      savedSession.status === 'completed'
        ? 'completed'
        : savedSession.status === 'skipped'
          ? 'skipped'
          : 'pending';
    return {
      date: convertToSaoPauloISOString(date),
      dayOfWeek,
      sessionStatus,
      updatedAt: convertToSaoPauloISOString((savedSession as any).updatedAt ?? new Date()),
    };
  }
}
