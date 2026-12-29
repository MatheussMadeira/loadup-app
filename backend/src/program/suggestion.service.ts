import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { incrementOf, measureTypeOf } from '../common/exercise/measure-type';
import { isWorkSet } from '../common/series/series-type';
import { exerciseRef, isSameExercise } from '../common/utils/exercise-match.util';
import { toObjectId } from '../common/utils/object-id.util';
import { escapeRegex } from '../common/utils/regex.util';
import { saoPauloDayKey } from '../common/utils/timezone.util';
import { ExerciseCatalogService } from '../exercise-catalog/exercise-catalog.service';
import { suggestNext } from '../progression/suggestion.logic';
import type { Exercise } from '../training-sheet/schemas/exercise.schema';
import {
  TrainingSession,
  TrainingSessionDocument,
} from '../training-session/schemas/training-session.schema';
import { Workout, WorkoutDocument, workoutLabel } from '../workouts/workout.schema';
import { mainExerciseIds } from './program.insights';
import { ProgramService } from './program.service';

/**
 * getSuggestion (fase 2e): a última série de trabalho de um exercício e a
 * próxima carga, pela faixa de reps e o incremento do exercício no treino.
 */
@Injectable()
export class SuggestionService {
  constructor(
    @InjectModel(Workout.name) private readonly workoutModel: Model<WorkoutDocument>,
    @InjectModel(TrainingSession.name) private readonly sessionModel: Model<TrainingSessionDocument>,
    private readonly catalog: ExerciseCatalogService,
    private readonly programs: ProgramService,
  ) {}

  async getSuggestion(userId: string, exerciseId: string, now = new Date()) {
    const exercise = await this.catalog.getExercise(userId, exerciseId);
    const ref = exerciseRef(exercise._id, exercise.name);
    const program = await this.programs.getProgram(userId);
    const active = program?.active ? program : null;

    // O exercício no treino: primeiro nos treinos do programa (na ordem), senão em qualquer treino.
    const programIds = active ? [...active.rotation, ...active.optional].map(String) : [];
    const workouts = await this.workoutModel.find({ userId: toObjectId(userId) }).lean().exec();
    const ordered = [
      ...programIds.map((id) => workouts.find((w) => String(w._id) === id)).filter((w): w is NonNullable<typeof w> => !!w),
      ...workouts.filter((w) => !programIds.includes(String(w._id))),
    ];
    let planned: { workout: (typeof workouts)[number]; exercise: Exercise } | null = null;
    for (const workout of ordered) {
      const match = workout.exercises.find((e) => isSameExercise({ exerciseId: e.exerciseId, exerciseName: e.name }, ref));
      if (match) {
        planned = { workout, exercise: match };
        break;
      }
    }

    const sessions = await this.sessionModel
      .find({
        userId: toObjectId(userId),
        status: { $ne: 'skipped' },
        date: { $lte: now },
        records: {
          $elemMatch: {
            $or: [
              { exerciseId: exercise._id },
              { exerciseName: new RegExp(`^\s*${escapeRegex(exercise.name.trim())}\s*$`, 'i') },
            ],
          },
        },
      })
      .sort({ date: -1 })
      .limit(10)
      .select('date records program workoutId workoutName')
      .lean()
      .exec();
    const last = sessions
      .map((s) => ({ session: s, records: (s.records ?? []).filter((r) => isSameExercise(r, ref)) }))
      .find((s) => s.records.some((r) => isWorkSet(r.seriesType)));

    const plannedExercise = planned?.exercise;
    const measureType = measureTypeOf(plannedExercise ?? { name: exercise.name, measureType: measureFromCatalog(exercise.measure) });
    const increment = incrementOf(plannedExercise ?? { name: exercise.name, measureType });
    const repsMaxByOrder = new Map<number, number>();
    for (const s of plannedExercise?.series ?? []) {
      if (isWorkSet(s.type) && typeof s.repsMax === 'number') repsMaxByOrder.set(s.order, s.repsMax);
    }
    const isMain = plannedExercise ? mainExerciseIds(planned!.workout.exercises).includes(plannedExercise._id) : false;
    const cycle = active ? await this.programs.cycleFor(active, now) : null;

    const suggestion = suggestNext({
      measureType,
      increment,
      isMain,
      repsMaxByOrder,
      lastSession: last ? { date: last.session.date, records: last.records, program: last.session.program ?? null } : null,
      current: cycle ? { cycle: cycle.cycle, deload: cycle.deload, incrementMain: cycle.incrementMain } : null,
    });
    return {
      exercise: { _id: exercise._id, name: exercise.name },
      workout: planned ? { workoutId: planned.workout._id, name: planned.workout.name, label: workoutLabel(planned.workout), exerciseId: planned.exercise._id } : null,
      measureType,
      isMain,
      lastSession: last ? { sessionId: last.session._id, date: last.session.date, day: saoPauloDayKey(last.session.date) } : null,
      ...suggestion,
    };
  }
}

function measureFromCatalog(measure: string | undefined) {
  return measure === 'time' ? 'time' : measure === 'distance' ? 'distance' : 'load_reps';
}
