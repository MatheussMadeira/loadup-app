import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { Series, SeriesSchema } from './series.schema';
import { MEASURE_TYPES, MeasureType } from '../../common/exercise/measure-type';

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

  /** Descanso entre as voltas do circuito (fase 2e), no primeiro exercício do grupo ou em todos. */
  @Prop({ required: false, min: 0, max: 3600 })
  restBetweenRoundsSec?: number;

  /**
   * Fase 2e: como o exercício é medido. Opcional: sem ele, vale o deduzido das
   * séries (measureTypeOf). Peso do corpo aceita carga extra opcional.
   */
  @Prop({ type: String, enum: MEASURE_TYPES, required: false })
  measureType?: MeasureType;

  /** Unilateral: cada série é feita de cada lado. */
  @Prop({ required: false })
  perSide?: boolean;

  /** Exercício principal: recebe +1 incremento no começo de cada ciclo. */
  @Prop({ required: false })
  isMain?: boolean;

  /** Incremento de progressão (kg, reps, m ou s conforme a medida); sem ele, o padrão. */
  @Prop({ required: false, min: 0.25, max: 50 })
  increment?: number;
}

export const ExerciseSchema = SchemaFactory.createForClass(Exercise);
