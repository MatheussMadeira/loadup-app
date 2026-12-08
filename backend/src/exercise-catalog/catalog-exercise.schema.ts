import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type CatalogExerciseDocument = CatalogExercise & Document;

/** Como a série desse exercício é medida (fase 2). */
export type ExerciseMeasure = 'reps' | 'time' | 'distance';

/**
 * Exercício com id estável (fase 2). Os 172 do catálogo (assets/exercises.json)
 * têm ownerId null; os personalizados de um usuário têm ownerId = ele.
 * Records, Workouts e o progresso referenciam este _id.
 */
@Schema({ collection: 'exercises', timestamps: true })
export class CatalogExercise {
  @Prop({ required: true })
  name: string;

  /** normalizeExerciseName(name): chave de busca e de casamento por nome. */
  @Prop({ required: true })
  normalizedName: string;

  @Prop({ required: true })
  muscleGroup: string;

  @Prop()
  videoUrl?: string;

  @Prop()
  tip?: string;

  @Prop({ type: String, enum: ['reps', 'time', 'distance'], default: 'reps' })
  measure: ExerciseMeasure;

  /** null = catálogo; senão, exercício personalizado deste usuário. */
  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  ownerId: Types.ObjectId | null;
}

export const CatalogExerciseSchema = SchemaFactory.createForClass(CatalogExercise);
// Um nome por dono (catálogo conta como o dono null).
CatalogExerciseSchema.index({ ownerId: 1, normalizedName: 1 }, { unique: true });
