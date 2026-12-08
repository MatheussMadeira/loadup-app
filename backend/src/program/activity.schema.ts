import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ActivityDocument = Activity & Document;
export const ACTIVITY_TYPES = ['boxing'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** Atividade fora da academia ("fiz boxe hoje"), uma por tipo e dia. */
@Schema({ collection: 'activities', timestamps: true })
export class Activity {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  /** Início do dia em SP. */
  @Prop({ required: true })
  date: Date;

  @Prop({ required: true, type: String, enum: ACTIVITY_TYPES })
  type: ActivityType;
}

export const ActivitySchema = SchemaFactory.createForClass(Activity);
ActivitySchema.index({ userId: 1, date: 1, type: 1 }, { unique: true });
