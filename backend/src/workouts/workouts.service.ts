import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { isValidObjectIdString, toObjectId } from '../common/utils/object-id.util';
import { normalizeExerciseName } from '../common/utils/exercise-name.util';
import { ExerciseMeasure } from '../exercise-catalog/catalog-exercise.schema';
import { ExerciseCatalogService } from '../exercise-catalog/exercise-catalog.service';
import { Exercise } from '../training-sheet/schemas/exercise.schema';
import { Series } from '../training-sheet/schemas/series.schema';
import { Program, ProgramDocument } from '../program/program.schema';
import { Workout, WorkoutDocument, workoutLabel } from './workout.schema';
import { deriveMeasureType, MeasureType } from '../common/exercise/measure-type';
import { AnySeriesType, normalizeSeriesType } from '../common/series/series-type';

/** Série no formato do brief (ver WorkoutSetDto). */
export interface WorkoutSetInput {
  type?: AnySeriesType;
  reps?: number;
  repsMin?: number;
  repsMax?: number;
  load?: number;
  rir?: number;
  restSec?: number;
  durationSec?: number;
  distanceM?: number;
  perSide?: boolean;
}

export interface WorkoutExerciseInput {
  exercise?: string;
  exerciseId?: string;
  muscleGroup?: string;
  sets: WorkoutSetInput[];
  groupId?: string;
  rounds?: number;
  tip?: string;
  videoUrl?: string;
  restBetweenRoundsSec?: number;
  measureType?: MeasureType;
  perSide?: boolean;
  isMain?: boolean;
  increment?: number;
}

export interface WorkoutInput {
  name: string;
  label?: string;
  notes?: string;
  exercises?: WorkoutExerciseInput[];
}

export interface WorkoutUpdate {
  name?: string;
  label?: string;
  notes?: string;
  exercises?: WorkoutExerciseInput[];
  exerciseOrder?: string[];
}

export interface WorkoutExerciseUpdate {
  sets?: WorkoutSetInput[];
  muscleGroup?: string;
  groupId?: string;
  rounds?: number;
  tip?: string;
  restBetweenRoundsSec?: number;
  measureType?: MeasureType;
  perSide?: boolean;
  isMain?: boolean;
  increment?: number;
}

/** Séries com carga e repetições de uma sessão concluída, para as sugestões. */
export interface LoadRecord {
  exerciseName: string;
  exerciseId?: Types.ObjectId | null;
  seriesOrder: number;
  weight: number;
  repsCompleted: number;
  restTime: number;
}

const DEFAULT_MUSCLE_GROUP = 'Outro';

@Injectable()
export class WorkoutsService {
  constructor(
    @InjectModel(Workout.name) private readonly workoutModel: Model<WorkoutDocument>,
    @InjectModel(Program.name) private readonly programModel: Model<ProgramDocument>,
    private readonly catalog: ExerciseCatalogService,
  ) {}

  listWorkouts(userId: string) {
    return this.workoutModel.find({ userId: toObjectId(userId) }).sort({ name: 1 }).exec();
  }

  async getWorkout(userId: string, workoutId: string) {
    const workout = isValidObjectIdString(workoutId)
      ? await this.workoutModel.findOne({ _id: toObjectId(workoutId), userId: toObjectId(userId) }).exec()
      : null;
    if (!workout) throw new NotFoundException({ message: 'Treino não encontrado', code: 'WORKOUT_NOT_FOUND' });
    return workout;
  }

  async findByName(userId: string, name: string) {
    return this.workoutModel.findOne({ userId: toObjectId(userId), name: name.trim() }).exec();
  }

  async createWorkout(userId: string, data: WorkoutInput) {
    if (await this.findByName(userId, data.name)) {
      throw new ConflictException({ message: 'Você já tem um treino com esse nome', code: 'WORKOUT_NAME_TAKEN' });
    }
    const exercises = await this.buildExercises(userId, data.exercises ?? []);
    return this.workoutModel.create({
      userId: toObjectId(userId),
      name: data.name.trim(),
      label: workoutLabel({ name: data.name, label: data.label }),
      ...(data.notes !== undefined && { notes: data.notes }),
      exercises,
    });
  }

  async updateWorkout(userId: string, workoutId: string, data: WorkoutUpdate) {
    const workout = await this.getWorkout(userId, workoutId);
    if (data.exercises && data.exerciseOrder) {
      throw new BadRequestException({ message: 'Envie exercises ou exerciseOrder, não os dois', code: 'INVALID_WORKOUT_UPDATE' });
    }
    if (data.name !== undefined && data.name.trim() !== workout.name) {
      const clash = await this.findByName(userId, data.name);
      if (clash) throw new ConflictException({ message: 'Você já tem um treino com esse nome', code: 'WORKOUT_NAME_TAKEN' });
      workout.name = data.name.trim();
    }
    if (data.label !== undefined) workout.label = data.label.trim();
    if (data.notes !== undefined) workout.notes = data.notes;
    if (data.exercises) {
      workout.exercises = await this.buildExercises(userId, data.exercises);
    }
    if (data.exerciseOrder) {
      const byId = new Map(workout.exercises.map((ex) => [ex._id, ex]));
      const valid =
        data.exerciseOrder.length === workout.exercises.length &&
        new Set(data.exerciseOrder).size === data.exerciseOrder.length &&
        data.exerciseOrder.every((id) => byId.has(id));
      if (!valid) throw new BadRequestException({ message: 'exerciseOrder precisa ter todos os exercícios do treino', code: 'INVALID_EXERCISE_ORDER' });
      workout.exercises = data.exerciseOrder.map((id, i) => ({ ...plain(byId.get(id)!), order: i + 1 }));
    }
    workout.markModified('exercises');
    return workout.save();
  }

  /** Apaga o treino. 409 se ele está no programa (tire de lá primeiro). */
  async deleteWorkout(userId: string, workoutId: string) {
    const workout = await this.getWorkout(userId, workoutId);
    const inProgram = await this.programModel
      .exists({
        userId: toObjectId(userId),
        $or: [{ rotation: workout._id }, { optional: workout._id }],
      })
      .exec();
    if (inProgram) {
      throw new ConflictException({ message: 'Esse treino está no programa; tire ele da fila antes de apagar', code: 'WORKOUT_IN_PROGRAM' });
    }
    await this.workoutModel.deleteOne({ _id: workout._id }).exec();
    return { deleted: true, workoutId: workout._id };
  }

  /** addExerciseToWorkout: acrescenta no fim do treino. */
  async addExerciseToWorkout(userId: string, workoutId: string, input: WorkoutExerciseInput) {
    const workout = await this.getWorkout(userId, workoutId);
    if (workout.exercises.length >= 30) {
      throw new BadRequestException({ message: 'Um treino tem no máximo 30 exercícios', code: 'WORKOUT_FULL' });
    }
    const exercise = await this.buildExercise(userId, input, workout.exercises.length + 1);
    const updated = await this.workoutModel
      .findOneAndUpdate(
        { _id: workout._id, userId: toObjectId(userId) },
        { $push: { exercises: exercise } },
        { new: true, runValidators: true },
      )
      .exec();
    return { workout: updated!, exercise };
  }

  async updateWorkoutExercise(
    userId: string,
    workoutId: string,
    exerciseId: string,
    data: WorkoutExerciseUpdate,
  ) {
    const workout = await this.getWorkout(userId, workoutId);
    const exercise = workout.exercises.find((ex) => ex._id === exerciseId);
    if (!exercise) throw new NotFoundException({ message: 'Exercício não encontrado no treino', code: 'WORKOUT_EXERCISE_NOT_FOUND' });
    if (data.sets) exercise.series = data.sets.map((set, i) => buildSeries(set, i + 1));
    if (data.muscleGroup) exercise.muscleGroup = data.muscleGroup;
    if (data.groupId !== undefined) exercise.groupId = data.groupId || undefined;
    if (data.rounds !== undefined) exercise.rounds = data.rounds;
    if (data.tip !== undefined) exercise.tip = data.tip || undefined;
    if (data.restBetweenRoundsSec !== undefined) exercise.restBetweenRoundsSec = data.restBetweenRoundsSec;
    if (data.measureType !== undefined) exercise.measureType = data.measureType;
    else if (data.sets && !exercise.measureType) exercise.measureType = deriveMeasureType(exercise.series);
    if (data.perSide !== undefined) exercise.perSide = data.perSide;
    if (data.isMain !== undefined) exercise.isMain = data.isMain;
    if (data.increment !== undefined) exercise.increment = data.increment;
    workout.markModified('exercises');
    return workout.save();
  }

  async removeWorkoutExercise(userId: string, workoutId: string, exerciseId: string) {
    const workout = await this.getWorkout(userId, workoutId);
    const remaining = workout.exercises.filter((ex) => ex._id !== exerciseId);
    if (remaining.length === workout.exercises.length) {
      throw new NotFoundException({ message: 'Exercício não encontrado no treino', code: 'WORKOUT_EXERCISE_NOT_FOUND' });
    }
    workout.exercises = remaining.map((ex, i) => ({ ...plain(ex), order: i + 1 }));
    workout.markModified('exercises');
    return workout.save();
  }

  /**
   * Carga sugerida de várias séries de um exercício do treino (alerta de
   * platô ou de faixa de repetições no modo programa). markAsNew mostra o
   * selo "peso novo" até o próximo registro. Grava só as séries tocadas.
   */
  async setSuggestedWeight(
    userId: string,
    workoutId: string,
    exerciseId: string,
    updates: Array<{ seriesOrder: number; suggestedWeight: number | null }>,
    markAsNew = false,
  ) {
    const workout = await this.getWorkout(userId, workoutId);
    const exercise = workout.exercises.find((ex) => ex._id === exerciseId);
    if (!exercise) {
      throw new NotFoundException({ message: 'Exercício não encontrado no treino', code: 'WORKOUT_EXERCISE_NOT_FOUND' });
    }
    const orders = new Set(exercise.series.map((s) => s.order));
    const valid = updates.filter((u) => orders.has(u.seriesOrder));
    if (!valid.length) return workout;
    const $set: Record<string, unknown> = {};
    const $unset: Record<string, ''> = {};
    const arrayFilters: Record<string, unknown>[] = [{ 'e._id': exerciseId }];
    valid.forEach((u, i) => {
      const path = `exercises.$[e].series.$[s${i}]`;
      if (u.suggestedWeight === null) $unset[`${path}.suggestedWeight`] = '';
      else $set[`${path}.suggestedWeight`] = u.suggestedWeight;
      $set[`${path}.suggestedWeightIsNew`] = markAsNew;
      arrayFilters.push({ [`s${i}.order`]: u.seriesOrder });
    });
    await this.workoutModel
      .updateOne(
        { _id: workout._id },
        { $set, ...(Object.keys($unset).length ? { $unset } : {}) },
        { arrayFilters },
      )
      .exec();
    return this.getWorkout(userId, workoutId);
  }

  /**
   * Depois de concluir uma sessão do programa, a carga, as reps e o descanso
   * feitos viram a sugestão da próxima vez, série a série (como a ficha
   * semanal faz). Grava só as séries tocadas (arrayFilters).
   */
  async syncSuggestionsFromSession(userId: string, workoutId: string, records: LoadRecord[]) {
    if (!records.length || !isValidObjectIdString(workoutId)) return;
    const workout = await this.workoutModel
      .findOne({ _id: toObjectId(workoutId), userId: toObjectId(userId) })
      .lean()
      .exec();
    if (!workout) return;
    const $set: Record<string, unknown> = {};
    const arrayFilters: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    for (const record of records) {
      const exercise = workout.exercises.find(
        (ex) =>
          (record.exerciseId && ex.exerciseId && String(ex.exerciseId) === String(record.exerciseId)) ||
          normalizeExerciseName(ex.name) === normalizeExerciseName(record.exerciseName),
      );
      const series = exercise?.series.find((s) => s.order === record.seriesOrder);
      if (!exercise || !series) continue;
      const key = `${exercise._id}#${record.seriesOrder}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const i = arrayFilters.length;
      const path = `exercises.$[e${i}].series.$[s${i}]`;
      if (series.suggestedWeightIsNew) {
        // Carga nova vinda de um alerta nesta sessão: fica a carga nova (não a
        // feita antes do alerta) e o selo sai, para a próxima vez sincronizar.
        $set[`${path}.suggestedWeightIsNew`] = false;
      } else {
        $set[`${path}.suggestedWeight`] = record.weight;
        $set[`${path}.suggestedReps`] = record.repsCompleted;
        $set[`${path}.suggestedRestTime`] = record.restTime;
      }
      arrayFilters.push({ [`e${i}._id`]: exercise._id }, { [`s${i}.order`]: record.seriesOrder });
    }
    if (!arrayFilters.length) return;
    await this.workoutModel.updateOne({ _id: workout._id }, { $set }, { arrayFilters }).exec();
  }

  private async buildExercises(userId: string, inputs: WorkoutExerciseInput[]) {
    const out: Exercise[] = [];
    for (const [i, input] of inputs.entries()) out.push(await this.buildExercise(userId, input, i + 1));
    return out;
  }

  /**
   * Exercício pelo id (catálogo ou personalizado do usuário) ou pelo nome.
   * Nome fora do catálogo vira exercício personalizado do usuário, com o
   * tipo de medida tirado das séries (tempo, distância ou repetições).
   */
  private async buildExercise(userId: string, input: WorkoutExerciseInput, order: number): Promise<Exercise> {
    const series = input.sets.map((set, i) => buildSeries(set, i + 1));
    let ref;
    if (input.exerciseId) {
      ref = await this.catalog.getExercise(userId, input.exerciseId);
    } else if (input.exercise) {
      ref = (
        await this.catalog.findOrCreateCustom(userId, {
          name: input.exercise,
          muscleGroup: input.muscleGroup ?? DEFAULT_MUSCLE_GROUP,
          measure: measureOf(series),
        })
      ).exercise;
    } else {
      throw new BadRequestException({ message: 'Informe o exercício pelo nome (exercise) ou pelo exerciseId', code: 'EXERCISE_REQUIRED' });
    }
    const videoUrl = input.videoUrl ?? ref.videoUrl;
    const tip = input.tip ?? ref.tip;
    return {
      _id: new Types.ObjectId().toHexString(),
      name: ref.name,
      muscleGroup: input.muscleGroup ?? ref.muscleGroup,
      exerciseId: ref._id,
      series,
      order,
      database: !ref.custom,
      ...(input.groupId && { groupId: input.groupId }),
      ...(input.rounds !== undefined && { rounds: input.rounds }),
      ...(videoUrl && { videoUrl }),
      ...(tip && { tip }),
      ...(input.restBetweenRoundsSec !== undefined && { restBetweenRoundsSec: input.restBetweenRoundsSec }),
      measureType: input.measureType ?? deriveMeasureType(series),
      perSide: input.perSide ?? series.some((s) => s.perSide === true),
      ...(input.isMain !== undefined && { isMain: input.isMain }),
      ...(input.increment !== undefined && { increment: input.increment }),
    } as Exercise;
  }
}

/** Série do treino a partir do formato do brief. */
function buildSeries(set: WorkoutSetInput, order: number): Series {
  const repsMin = set.reps ?? set.repsMin ?? set.repsMax;
  const repsMax = set.reps ?? set.repsMax ?? set.repsMin;
  if (repsMin === undefined && set.durationSec === undefined && set.distanceM === undefined) {
    throw new BadRequestException({ message: `Série ${order}: informe repetições, tempo ou distância`, code: 'INVALID_SET' });
  }
  const series: Series = { type: normalizeSeriesType(set.type) ?? 'work', order, perSide: set.perSide ?? false };
  if (repsMin !== undefined) {
    series.repsMin = repsMin;
    series.repsMax = repsMax;
  }
  if (set.load !== undefined) series.suggestedWeight = set.load;
  if (set.rir !== undefined) series.rirTarget = set.rir;
  if (set.restSec !== undefined) series.restTime = set.restSec;
  if (set.durationSec !== undefined) series.durationSec = set.durationSec;
  if (set.distanceM !== undefined) series.distanceM = set.distanceM;
  return series;
}

function measureOf(series: Series[]): ExerciseMeasure {
  if (series.every((s) => s.durationSec !== undefined && s.repsMin === undefined)) return 'time';
  if (series.every((s) => s.distanceM !== undefined && s.repsMin === undefined)) return 'distance';
  return 'reps';
}

/** Subdocumento como objeto simples (para reordenar sem levar o estado do Mongoose). */
function plain(ex: Exercise): Exercise {
  const maybeDoc = ex as Exercise & { toObject?: () => Exercise };
  return typeof maybeDoc.toObject === 'function' ? maybeDoc.toObject() : { ...ex };
}
