import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import { SessionRecord, SessionRecordSchema } from './session-record.schema';

export type TrainingSessionDocument = TrainingSession & Document;

/** Notas de 0 a 10 dadas ao concluir (fase 2). */
@Schema({ _id: false })
export class SessionRatings {
  @Prop({ min: 0, max: 10 })
  effort?: number;

  @Prop({ min: 0, max: 10 })
  sleep?: number;

  @Prop({ min: 0, max: 10 })
  boxing?: number;
}
export const SessionRatingsSchema = SchemaFactory.createForClass(SessionRatings);

/** Onde o treino caiu no ciclo do programa, gravado quando a sessão começa. */
@Schema({ _id: false })
export class SessionProgramContext {
  @Prop({ required: true })
  cycle: number;

  @Prop({ required: true })
  week: number;

  @Prop({ type: Number, default: null })
  rirMin: number | null;

  @Prop({ type: Number, default: null })
  rirMax: number | null;

  @Prop({ required: true })
  volumeMultiplier: number;

  @Prop({ required: true })
  deload: boolean;
}
export const SessionProgramContextSchema = SchemaFactory.createForClass(SessionProgramContext);

@Schema({ timestamps: true })
export class TrainingSession {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true })
  date: Date;

  @Prop({ required: true })
  dayOfWeek: string;

  @Prop({ required: true, enum: ['partial', 'active', 'completed', 'skipped'] })
  status: 'partial' | 'active' | 'completed' | 'skipped';

  @Prop({ type: [SessionRecordSchema], default: [] })
  records: SessionRecord[];

  @Prop()
  completedAt?: Date;

  @Prop()
  startedAt?: Date;

  @Prop({ default: 0 })
  activeSeconds: number;

  @Prop()
  lastResumedAt?: Date;

  /** Modo programa: o treino (A, B, C, D) feito nesta sessão. null = ficha semanal. */
  @Prop({ type: Types.ObjectId, ref: 'Workout', default: null })
  workoutId?: Types.ObjectId | null;

  /** Nome do treino na hora da sessão (o histórico continua legível se ele for apagado). */
  @Prop()
  workoutName?: string;

  @Prop({ type: SessionProgramContextSchema })
  program?: SessionProgramContext;

  /** clientId do POST /program/sessions que escolheu o treino (reenvio da fila offline). */
  @Prop()
  startClientId?: string;

  @Prop({ type: SessionRatingsSchema })
  ratings?: SessionRatings;
}

export const TrainingSessionSchema = SchemaFactory.createForClass(TrainingSession);
TrainingSessionSchema.index({ userId: 1, date: 1 }, { unique: true });
TrainingSessionSchema.index({ userId: 1, startClientId: 1 }, { sparse: true });
