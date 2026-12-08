import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { ANY_SERIES_TYPES, AnySeriesType } from '../../common/series/series-type';

export type SessionRecordDocument = SessionRecord & Document;

@Schema()
export class SessionRecord {
  /** Id gerado no cliente; garante que o reenvio da mesma série não duplica. */
  @Prop({ required: false })
  clientId?: string;

  @Prop({ required: true })
  exerciseName: string;

  /** Nome novo (fase 2e) ou antigo, até a migração. Compare com isWorkSet & cia. */
  @Prop({ type: String, required: true, enum: ANY_SERIES_TYPES })
  seriesType: AnySeriesType;

  @Prop({ required: true })
  seriesOrder: number;

  /**
   * Exercício com id (fase 2): resolvido pelo nome na gravação. null quando
   * o nome não casa com o catálogo nem com um personalizado; exerciseName
   * continua sendo a fonte para esses.
   */
  @Prop({ type: Types.ObjectId, ref: 'CatalogExercise', default: null, index: true })
  exerciseId?: Types.ObjectId | null;

  /**
   * Carga e repetições: obrigatórias numa série por repetições, ausentes numa
   * série só de tempo ou distância (fase 2). 0 kg = peso do corpo.
   */
  @Prop({ required: false, min: 0, max: 500 })
  weight?: number;

  @Prop({ required: false, min: 0, max: 1000 })
  repsCompleted?: number;

  /** Série por tempo (prancha, isometria), em segundos. */
  @Prop({ required: false, min: 1, max: 3600 })
  durationSec?: number;

  /** Série por distância (corrida, farmer walk), em metros. */
  @Prop({ required: false, min: 1, max: 50000 })
  distanceM?: number;

  /** Repetições na reserva que o usuário informou (opcional). */
  @Prop({ required: false, min: 0, max: 10 })
  rirActual?: number;

  /** Série por lado (fase 2e): esquerda ou direita; null/ausente = os dois juntos. */
  @Prop({ type: String, enum: ['left', 'right', null], default: undefined })
  side?: 'left' | 'right' | null;

  /** Quando a série foi feita (relógio do aparelho, limitado a agora). */
  @Prop({ type: Date })
  completedAt?: Date;

  // Só afrouxado (600 → 3600): apertar quebraria o save de sessões antigas.
  @Prop({ required: true, min: 0, max: 3600 })
  restTime: number;
}

export const SessionRecordSchema = SchemaFactory.createForClass(SessionRecord);

/**
 * Série medida por carga e repetições. Progressão, platô e sugestões só
 * olham essas; séries só de tempo ou distância (fase 2) ficam de fora.
 */
export function isLoadSet<T extends { weight?: number | null; repsCompleted?: number | null }>(
  record: T,
): record is T & { weight: number; repsCompleted: number } {
  return typeof record.weight === 'number' && typeof record.repsCompleted === 'number';
}
