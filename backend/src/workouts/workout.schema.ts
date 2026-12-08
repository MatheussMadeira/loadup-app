import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { Exercise, ExerciseSchema } from '../training-sheet/schemas/exercise.schema';

export type WorkoutDocument = Workout & Document;

/**
 * Treino sem dia fixo (fase 2) do modo programa: quantos o usuário quiser,
 * com nome livre e rótulo curto. Os exercícios e
 * séries têm o mesmo formato dos da ficha semanal, que continua existindo.
 */
@Schema({ collection: 'workouts', timestamps: true })
export class Workout {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 60 })
  name: string;

  /**
   * Rótulo curto (fase 2e): "A", "Sup", "P1". Gravado na criação; dados
   * antigos sem ele usam o deduzido do nome (workoutLabel).
   */
  @Prop({ trim: true, maxlength: 4 })
  label?: string;

  @Prop({ type: [ExerciseSchema], default: [] })
  exercises: Exercise[];

  @Prop({ trim: true, maxlength: 500 })
  notes?: string;
}

export const WorkoutSchema = SchemaFactory.createForClass(Workout);
WorkoutSchema.index({ userId: 1, name: 1 }, { unique: true });

/**
 * Rótulo do treino: o gravado, ou deduzido do nome: a última palavra se ela
 * tem até 3 caracteres ("Treino A" → "A", "Upper 2" → "2"), senão a
 * primeira letra ("Pernas" → "P").
 */
export function workoutLabel(workout: { name: string; label?: string | null }): string {
  if (workout.label && workout.label.trim()) return workout.label.trim();
  const words = workout.name.trim().split(/\s+/).filter(Boolean);
  const last = words[words.length - 1] ?? '';
  if (words.length > 1 && last.length <= 3) return last.toUpperCase();
  return (words[0]?.[0] ?? '?').toUpperCase();
}
