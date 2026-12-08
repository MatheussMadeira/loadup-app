import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { Series, SeriesSchema } from './series.schema';

export type ExerciseDocument = Exercise & Document;

@Schema({ _id: false })
export class Exercise {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  muscleGroup: string;

  @Prop({ type: [SeriesSchema], default: [] })
  series: Series[];

  @Prop({ required: true })
  order: number;

  @Prop({ required: false })
  type?: string;

  @Prop({ required: false })
  instructions?: string;

  @Prop({ required: false })
  videoUrl?: string;

  @Prop({ required: false })
  tip?: string;

  @Prop({ default: true })
  database: boolean;

  /** Exercício com id (fase 2), quando o nome casa com o catálogo ou um personalizado. */
  @Prop({ type: Types.ObjectId, ref: 'CatalogExercise', default: null })
  exerciseId?: Types.ObjectId | null;

  /**
   * Circuito/superset (fase 2): exercícios com o mesmo groupId são feitos em
   * sequência, por `rounds` voltas.
   */
  @Prop({ required: false })
  groupId?: string;

  @Prop({ required: false, min: 1, max: 20 })
  rounds?: number;
}

export const ExerciseSchema = SchemaFactory.createForClass(Exercise);
