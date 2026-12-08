import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { Exercise, ExerciseSchema } from '../training-sheet/schemas/exercise.schema';

export type WorkoutDocument = Workout & Document;

/**
 * Treino sem dia fixo (fase 2): A, B, C, D do modo programa. Os exercícios e
 * séries têm o mesmo formato dos da ficha semanal, que continua existindo.
 */
@Schema({ collection: 'workouts', timestamps: true })
export class Workout {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 60 })
  name: string;

  @Prop({ type: [ExerciseSchema], default: [] })
  exercises: Exercise[];

  @Prop({ trim: true, maxlength: 500 })
  notes?: string;
}

export const WorkoutSchema = SchemaFactory.createForClass(Workout);
WorkoutSchema.index({ userId: 1, name: 1 }, { unique: true });
