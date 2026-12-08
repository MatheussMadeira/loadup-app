import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type SessionRecordDocument = SessionRecord & Document;

@Schema()
export class SessionRecord {
  /** Id gerado no cliente; garante que o reenvio da mesma série não duplica. */
  @Prop({ required: false })
  clientId?: string;

  @Prop({ required: true })
  exerciseName: string;

  @Prop({ required: true, enum: ['warm-up', 'adjustment', 'working'] })
  seriesType: 'warm-up' | 'adjustment' | 'working';

  @Prop({ required: true })
  seriesOrder: number;

  @Prop({ required: true, min: 0.5, max: 500 })
  weight: number;

  @Prop({ required: true, min: 0, max: 1000 })
  repsCompleted: number;

  // Só afrouxado (600 → 3600): apertar quebraria o save de sessões antigas.
  @Prop({ required: true, min: 0, max: 3600 })
  restTime: number;
}

export const SessionRecordSchema = SchemaFactory.createForClass(SessionRecord);
