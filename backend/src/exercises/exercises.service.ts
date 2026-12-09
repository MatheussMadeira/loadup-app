import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  TrainingSheet,
  TrainingSheetDocument,
} from '../training-sheet/schemas/training-sheet.schema';
import { toObjectId } from '../common/utils/object-id.util';
import { ExerciseCatalogService } from '../exercise-catalog/exercise-catalog.service';
import { FichaMeasureType, FichaSeriesInput, normalizeFichaSeries } from './ficha-measure';

/** Campos de uma série a gravar; null/undefined removem o campo. */
interface SeriesWrite {
  exerciseId: string;
  seriesOrder: number;
  fields: Partial<
    Record<
      'suggestedWeight' | 'suggestedReps' | 'suggestedRestTime' | 'suggestedWeightIsNew',
      number | boolean | null | undefined
    >
  >;
}

@Injectable()
export class ExercisesService {
  constructor(
    @InjectModel(TrainingSheet.name)
    private readonly trainingSheetModel: Model<TrainingSheetDocument>,
    private readonly exerciseCatalog: ExerciseCatalogService,
  ) {}

  private getDay(sheet: TrainingSheetDocument, dayOfWeek: string) {
    const day = sheet.days.find((d) => d.dayOfWeek === dayOfWeek);
    if (!day) {
      throw new NotFoundException('Day not found');
    }
    return day;
  }

  async addExerciseToDay(
    userId: string,
    dayOfWeek: string,
    payload: {
      name: string;
      muscleGroup: string;
      series: FichaSeriesInput[];
      videoUrl?: string;
      tip?: string;
      measureType?: FichaMeasureType;
    },
  ) {
    const series = normalizeFichaSeries(payload.measureType, payload.series);
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    if (day.status === 'rest') {
      throw new ConflictException('Cannot add exercises to a rest day');
    }
    const exercise = {
      _id: new Types.ObjectId().toHexString(),
      name: payload.name,
      muscleGroup: payload.muscleGroup,
      exerciseId: await this.exerciseCatalog.resolveId(userId, payload.name),
      order: day.exercises.length + 1,
      series,
      database: false,
      ...(payload.measureType && { measureType: payload.measureType }),
      ...(payload.videoUrl && { videoUrl: payload.videoUrl }),
      ...(payload.tip && { tip: payload.tip }),
    };
    day.exercises.push(exercise);
    sheet.markModified('days');
    await sheet.save();
    return exercise;
  }

  async getExercisesForDay(userId: string, dayOfWeek: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    return day.exercises;
  }

  async getExerciseById(userId: string, dayOfWeek: string, exerciseId: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    const exercise = day.exercises.find((ex) => ex._id === exerciseId);
    if (!exercise) {
      throw new NotFoundException('Exercise not found');
    }
    return exercise;
  }

  async updateExerciseInDay(
    userId: string,
    dayOfWeek: string,
    exerciseId: string,
    payload: {
      name?: string;
      muscleGroup?: string;
      series?: FichaSeriesInput[];
      videoUrl?: string;
      tip?: string;
      measureType?: FichaMeasureType;
    },
  ) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    const exercise = day.exercises.find((ex) => ex._id === exerciseId);
    if (!exercise) {
      throw new NotFoundException('Exercise not found');
    }
    if (payload.name && payload.name !== exercise.name) {
      exercise.name = payload.name;
      exercise.exerciseId = await this.exerciseCatalog.resolveId(userId, payload.name);
    }
    if (payload.muscleGroup) {
      exercise.muscleGroup = payload.muscleGroup;
    }
    if (payload.series || payload.measureType !== undefined) {
      // Tipo novo (ou séries novas): as séries precisam combinar com o tipo final.
      const measureType =
        payload.measureType ?? (exercise.measureType as FichaMeasureType | undefined);
      const source = (payload.series ?? exercise.series) as FichaSeriesInput[];
      const normalized = normalizeFichaSeries(measureType, source);
      // Sem séries novas, preserva as sugestões gravadas em cada série.
      exercise.series = (
        payload.series
          ? normalized
          : normalized.map((n, i) => ({ ...suggestionsOf(exercise.series[i]), ...n }))
      ) as typeof exercise.series;
      if (payload.measureType !== undefined) exercise.measureType = payload.measureType;
    }
    if (payload.videoUrl !== undefined) {
      exercise.videoUrl = payload.videoUrl;
    }
    if (payload.tip !== undefined) {
      exercise.tip = payload.tip;
    }
    sheet.markModified('days');
    await sheet.save();
    return exercise;
  }

  async updateSuggestedWeight(
    userId: string,
    dayOfWeek: string,
    exerciseId: string,
    seriesOrder: number,
    suggestedWeight: number | null,
  ) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    const exercise = day.exercises.find((ex) => ex._id === exerciseId);
    if (!exercise) {
      throw new NotFoundException('Exercise not found');
    }
    const series = exercise.series.find((s: any) => s.order === seriesOrder);
    if (!series) {
      throw new NotFoundException('Series not found');
    }
    (series as any).suggestedWeight = suggestedWeight ?? undefined;
    await this.patchSeries(userId, dayOfWeek, [
      { exerciseId, seriesOrder, fields: { suggestedWeight } },
    ]);
    return exercise;
  }

  async bulkUpdateSuggestedWeight(
    userId: string,
    dayOfWeek: string,
    exerciseId: string,
    updates: Array<{ seriesOrder: number; suggestedWeight: number | null }>,
    markAsNew = false,
  ) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    const exercise = day.exercises.find((ex) => ex._id === exerciseId);
    if (!exercise) {
      throw new NotFoundException('Exercise not found');
    }
    const writes: SeriesWrite[] = [];
    for (const update of updates) {
      const series = exercise.series.find((s: any) => s.order === update.seriesOrder);
      if (series) {
        (series as any).suggestedWeight = update.suggestedWeight ?? undefined;
        (series as any).suggestedWeightIsNew = markAsNew;
        writes.push({
          exerciseId,
          seriesOrder: update.seriesOrder,
          fields: { suggestedWeight: update.suggestedWeight, suggestedWeightIsNew: markAsNew },
        });
      }
    }
    await this.patchSeries(userId, dayOfWeek, writes);
    return exercise;
  }

  async updateSeriesSuggestions(
    userId: string,
    dayOfWeek: string,
    exerciseId: string,
    seriesOrder: number,
    suggestions: {
      suggestedWeight?: number | null;
      suggestedReps?: number | null;
      suggestedRestTime?: number | null;
    },
  ) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    const exercise = day.exercises.find((ex) => ex._id === exerciseId);
    if (!exercise) {
      throw new NotFoundException('Exercise not found');
    }
    const series = exercise.series.find((s: any) => s.order === seriesOrder);
    if (!series) {
      throw new NotFoundException('Series not found');
    }
    const fields: SeriesWrite['fields'] = {};
    if (suggestions.suggestedWeight !== undefined) {
      fields.suggestedWeight = suggestions.suggestedWeight;
      fields.suggestedWeightIsNew = false;
      (series as any).suggestedWeight = suggestions.suggestedWeight ?? undefined;
      // Peso de verdade registrado nessa série: o badge de "peso novo" (se
      // havia um, de um ajuste de platô) já cumpriu seu papel.
      (series as any).suggestedWeightIsNew = false;
    }
    if (suggestions.suggestedReps !== undefined) {
      fields.suggestedReps = suggestions.suggestedReps;
      (series as any).suggestedReps = suggestions.suggestedReps ?? undefined;
    }
    if (suggestions.suggestedRestTime !== undefined) {
      fields.suggestedRestTime = suggestions.suggestedRestTime;
      (series as any).suggestedRestTime = suggestions.suggestedRestTime ?? undefined;
    }
    await this.patchSeries(userId, dayOfWeek, [{ exerciseId, seriesOrder, fields }]);
    return exercise;
  }

  /**
   * Sincroniza suggestedWeight/suggestedReps/suggestedRestTime de cada série
   * com o que foi de fato registrado na sessão mais recente concluída,
   * casando por exerciseName + seriesOrder. É a fonte de verdade final —
   * roda depois de terminar o treino, então sobrescreve qualquer sugestão
   * intermediária (ex.: ajuste de RepRangeAlert em séries ainda não feitas).
   */
  async syncSuggestionsFromSession(
    userId: string,
    dayOfWeek: string,
    records: Array<{
      exerciseName: string;
      seriesOrder: number;
      weight: number;
      repsCompleted: number;
      restTime: number;
    }>,
  ) {
    if (!records.length) return;
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) return;
    const day = sheet.days.find((d) => d.dayOfWeek === dayOfWeek);
    if (!day) return;

    const normalize = (label: string) => label.trim().toLowerCase();
    const writes: SeriesWrite[] = [];

    for (const record of records) {
      const exercise = day.exercises.find(
        (ex) => normalize(ex.name) === normalize(record.exerciseName),
      );
      if (!exercise) continue;
      const series = exercise.series.find((s: any) => s.order === record.seriesOrder);
      if (!series) continue;

      // Uma série que acabou de disparar um alerta de platô já tem um
      // registro nesta mesma sessão (a detecção só roda depois de salvar o
      // registro) — sem essa checagem, o sync abaixo sobrescreveria o peso
      // recém-confirmado no modal de volta pro peso que já tinha sido feito,
      // no mesmo instante em que a sessão termina.
      if ((series as any).suggestedWeightIsNew) continue;

      writes.push({
        exerciseId: exercise._id,
        seriesOrder: record.seriesOrder,
        fields: {
          suggestedWeight: record.weight,
          suggestedReps: record.repsCompleted,
          suggestedRestTime: record.restTime,
        },
      });
    }
    await this.patchSeries(userId, dayOfWeek, writes);
  }

  async reorderExercisesInDay(userId: string, dayOfWeek: string, orderedIds: string[]) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    const exerciseMap = new Map(day.exercises.map((ex) => [ex._id, ex]));
    if (
      orderedIds.length !== day.exercises.length ||
      orderedIds.some((id) => !exerciseMap.has(id))
    ) {
      throw new NotFoundException('Invalid exercise IDs');
    }
    day.exercises = orderedIds.map((id, idx) => ({ ...exerciseMap.get(id)!, order: idx + 1 }));
    sheet.markModified('days');
    await sheet.save();
    return day.exercises;
  }

  async deleteExerciseFromDay(userId: string, dayOfWeek: string, exerciseId: string) {
    const sheet = await this.trainingSheetModel.findOne({ userId: toObjectId(userId) }).exec();
    if (!sheet) {
      throw new NotFoundException('Training sheet not found');
    }
    const day = this.getDay(sheet, dayOfWeek);
    const index = day.exercises.findIndex((ex) => ex._id === exerciseId);
    if (index === -1) {
      throw new NotFoundException('Exercise not found');
    }
    day.exercises.splice(index, 1);
    day.exercises = day.exercises.map((exercise, idx) => ({ ...exercise, order: idx + 1 }));
    sheet.markModified('days');
    await sheet.save();
  }

  /**
   * M8: grava só os campos das séries indicadas, com arrayFilters, em vez de
   * regravar a ficha inteira (save com markModified('days')). Dois saves ao
   * mesmo tempo, em séries diferentes, não se sobrescrevem mais.
   */
  private async patchSeries(userId: string, dayOfWeek: string, writes: SeriesWrite[]) {
    // A mesma série duas vezes no mesmo update é conflito no Mongo: vale a última.
    const unique = new Map<string, SeriesWrite>();
    writes
      // Identificador de arrayFilter sem uso no update é erro no Mongo.
      .filter((w) => Object.keys(w.fields).length > 0)
      .forEach((w) => unique.set(`${w.exerciseId}#${w.seriesOrder}`, w));

    const $set: Record<string, unknown> = {};
    const $unset: Record<string, ''> = {};
    const arrayFilters: Record<string, unknown>[] = [{ 'd.dayOfWeek': dayOfWeek }];
    [...unique.values()].forEach((w, i) => {
      const path = `days.$[d].exercises.$[e${i}].series.$[s${i}]`;
      Object.entries(w.fields).forEach(([key, value]) => {
        if (value === null || value === undefined) $unset[`${path}.${key}`] = '';
        else $set[`${path}.${key}`] = value;
      });
      arrayFilters.push({ [`e${i}._id`]: w.exerciseId }, { [`s${i}.order`]: w.seriesOrder });
    });
    if (!Object.keys($set).length && !Object.keys($unset).length) return;

    await this.trainingSheetModel
      .updateOne(
        { userId: toObjectId(userId) },
        {
          ...(Object.keys($set).length ? { $set } : {}),
          ...(Object.keys($unset).length ? { $unset } : {}),
        },
        { arrayFilters },
      )
      .exec();
  }
}

/** Só os campos de sugestão de uma série gravada (subdocumento ou objeto). */
function suggestionsOf(series: unknown) {
  const raw =
    (series as { toObject?: () => Record<string, unknown> })?.toObject?.() ??
    (series as Record<string, unknown>) ??
    {};
  const keep = [
    'suggestedWeight',
    'suggestedReps',
    'suggestedRestTime',
    'suggestedWeightIsNew',
    'rirTarget',
    'perSide',
  ];
  return Object.fromEntries(keep.filter((k) => raw[k] !== undefined).map((k) => [k, raw[k]]));
}
