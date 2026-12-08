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
import { Workout, WorkoutDocument } from './workout.schema';

/** Série no formato do brief (ver WorkoutSetDto). */
export interface WorkoutSetInput {
  type?: 'warm-up' | 'adjustment' | 'working';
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
}

export interface WorkoutInput {
  name: string;
  notes?: string;
  exercises?: WorkoutExerciseInput[];
}

export interface WorkoutUpdate {
  name?: string;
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
    if (!workout) throw new NotFoundException('Treino não encontrado');
    return workout;
  }

  async findByName(userId: string, name: string) {
    return this.workoutModel.findOne({ userId: toObjectId(userId), name: name.trim() }).exec();
  }

  async createWorkout(userId: string, data: WorkoutInput) {
    if (await this.findByName(userId, data.name)) {
      throw new ConflictException('Você já tem um treino com esse nome');
    }
    const exercises = await this.buildExercises(userId, data.exercises ?? []);
    return this.workoutModel.create({
      userId: toObjectId(userId),
      name: data.name.trim(),
      ...(data.notes !== undefined && { notes: data.notes }),
      exercises,
    });
  }

  async updateWorkout(userId: string, workoutId: string, data: WorkoutUpdate) {
    const workout = await this.getWorkout(userId, workoutId);
    if (data.exercises && data.exerciseOrder) {
      throw new BadRequestException('Envie exercises ou exerciseOrder, não os dois');
    }
    if (data.name !== undefined && data.name.trim() !== workout.name) {
      const clash = await this.findByName(userId, data.name);
      if (clash) throw new ConflictException('Você já tem um treino com esse nome');
      workout.name = data.name.trim();
    }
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
      if (!valid) throw new BadRequestException('exerciseOrder precisa ter todos os exercícios do treino');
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
      throw new ConflictException('Esse treino está no programa; tire ele da fila antes de apagar');
    }
    await this.workoutModel.deleteOne({ _id: workout._id }).exec();
    return { deleted: true, workoutId: workout._id };
  }

  /** addExerciseToWorkout: acrescenta no fim do treino. */
  async addExerciseToWorkout(userId: string, workoutId: string, input: WorkoutExerciseInput) {
    const workout = await this.getWorkout(userId, workoutId);
    if (workout.exercises.length >= 30) {
      throw new BadRequestException('Um treino tem no máximo 30 exercícios');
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
    if (!exercise) throw new NotFoundException('Exercício não encontrado no treino');
    if (data.sets) exercise.series = data.sets.map((set, i) => buildSeries(set, i + 1));
    if (data.muscleGroup) exercise.muscleGroup = data.muscleGroup;
    if (data.groupId !== undefined) exercise.groupId = data.groupId || undefined;
    if (data.rounds !== undefined) exercise.rounds = data.rounds;
    if (data.tip !== undefined) exercise.tip = data.tip || undefined;
    workout.markModified('exercises');
    return workout.save();
  }

  async removeWorkoutExercise(userId: string, workoutId: string, exerciseId: string) {
    const workout = await this.getWorkout(userId, workoutId);
    const remaining = workout.exercises.filter((ex) => ex._id !== exerciseId);
    if (remaining.length === workout.exercises.length) {
      throw new NotFoundException('Exercício não encontrado no treino');
    }
    workout.exercises = remaining.map((ex, i) => ({ ...plain(ex), order: i + 1 }));
    workout.markModified('exercises');
    return workout.save();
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
      if (!exercise || !series || series.suggestedWeightIsNew) continue;
      const key = `${exercise._id}#${record.seriesOrder}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const i = arrayFilters.length;
      const path = `exercises.$[e${i}].series.$[s${i}]`;
      $set[`${path}.suggestedWeight`] = record.weight;
      $set[`${path}.suggestedReps`] = record.repsCompleted;
      $set[`${path}.suggestedRestTime`] = record.restTime;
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
      throw new BadRequestException('Informe o exercício pelo nome (exercise) ou pelo exerciseId');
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
    } as Exercise;
  }
}

/** Série do treino a partir do formato do brief. */
function buildSeries(set: WorkoutSetInput, order: number): Series {
  const repsMin = set.reps ?? set.repsMin ?? set.repsMax;
  const repsMax = set.reps ?? set.repsMax ?? set.repsMin;
  if (repsMin === undefined && set.durationSec === undefined && set.distanceM === undefined) {
    throw new BadRequestException(`Série ${order}: informe repetições, tempo ou distância`);
  }
  const series: Series = { type: set.type ?? 'working', order, perSide: set.perSide ?? false };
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
