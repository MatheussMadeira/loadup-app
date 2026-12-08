import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { ANY_SERIES_TYPES, AnySeriesType } from '../../common/series/series-type';

export type SeriesDocument = Series & Document;

@Schema({ _id: false })
export class Series {
  /** Nome novo (fase 2e) ou antigo, até a migração. Compare com isWorkSet & cia. */
  @Prop({ type: String, required: true, enum: ANY_SERIES_TYPES })
  type: AnySeriesType;

  @Prop({ required: false, min: 1, max: 200 })
  repsMin?: number;

  @Prop({ required: false, min: 1, max: 200 })
  repsMax?: number;

  /** @deprecated kept for migration; use repsMin/repsMax */
  @Prop({ required: false, min: 1, max: 200 })
  reps?: number;

  @Prop({ required: true })
  order: number;

  @Prop({ required: false })
  restTime?: number;

  @Prop({ required: false, min: 0, max: 500 })
  suggestedWeight?: number;

  @Prop({ required: false, min: 0, max: 1000 })
  suggestedReps?: number;

  @Prop({ required: false, min: 0, max: 600 })
  suggestedRestTime?: number;

  /** Peso sugerido acabou de ser ajustado por um alerta de platô, ainda não usado num registro real. */
  @Prop({ required: false, default: false })
  suggestedWeightIsNew?: boolean;

  // Fase 2: alvo de RIR e séries por tempo, distância ou por lado.
  @Prop({ required: false, min: 0, max: 10 })
  rirTarget?: number;

  @Prop({ required: false, min: 1, max: 3600 })
  durationSec?: number;

  @Prop({ required: false, min: 1, max: 50000 })
  distanceM?: number;

  /** Unilateral: cada série é feita dos dois lados. */
  @Prop({ required: false, default: false })
  perSide?: boolean;
}

export const SeriesSchema = SchemaFactory.createForClass(Series);
