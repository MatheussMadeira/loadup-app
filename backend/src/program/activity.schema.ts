import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type ActivityDocument = Activity & Document;
export const ACTIVITY_TYPES = ['boxing'] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

/** De onde veio o dia de boxe: academia ("fiz boxe hoje" e o formulário) ou sessão do PunchUp. */
export const ACTIVITY_SOURCES = ['gym', 'punchup'] as const;
export type ActivitySource = (typeof ACTIVITY_SOURCES)[number];

/** O que se faz no boxe da academia (formulário do PunchUp). */
export const GYM_BOXING_KINDS = ['technique', 'pads', 'bag', 'sparring', 'conditioning'] as const;
export type GymBoxingKind = (typeof GYM_BOXING_KINDS)[number];

/** "Sentiu progresso?": sim, um pouco, não. */
export const GYM_PROGRESS = ['yes', 'some', 'no'] as const;
export type GymProgress = (typeof GYM_PROGRESS)[number];

/** Detalhes opcionais do boxe na academia (PunchUp, "Registrar boxe na academia"). */
@Schema({ _id: false })
export class GymBoxingDetails {
  @Prop({ type: Number, min: 1, max: 600, default: null })
  durationMin: number | null;

  @Prop({ type: [String], enum: GYM_BOXING_KINDS, default: [] })
  activities: GymBoxingKind[];

  @Prop({ default: false })
  moreIntense: boolean;

  /** "Sentiu progresso?" (null = não respondeu). */
  @Prop({ type: String, enum: [...GYM_PROGRESS, null], default: null })
  progress: GymProgress | null;

  @Prop({ trim: true, maxlength: 500 })
  notes?: string;
}
export const GymBoxingDetailsSchema = SchemaFactory.createForClass(GymBoxingDetails);

/**
 * Dia de boxe ("fiz boxe hoje"), um por tipo e dia. O PunchUp (fase P) usa o
 * mesmo registro: a sessão concluída acrescenta a origem "punchup" e o
 * formulário da academia acrescenta os detalhes, sem duplicar o dia.
 */
@Schema({ collection: 'activities', timestamps: true })
export class Activity {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  /** Início do dia em SP. */
  @Prop({ required: true })
  date: Date;

  @Prop({ required: true, type: String, enum: ACTIVITY_TYPES })
  type: ActivityType;

  /** Origens do dia. Sem o campo (dados antigos) = academia. */
  @Prop({ type: [String], enum: ACTIVITY_SOURCES, default: undefined })
  sources?: ActivitySource[];

  @Prop({ type: GymBoxingDetailsSchema, default: undefined })
  gym?: GymBoxingDetails;
}

export const ActivitySchema = SchemaFactory.createForClass(Activity);
ActivitySchema.index({ userId: 1, date: 1, type: 1 }, { unique: true });

/** O dia teve boxe na academia? Dados antigos, sem origem, contam como academia. */
export function hasGymSource(activity: { sources?: readonly string[] | null }): boolean {
  return !activity.sources?.length || activity.sources.includes('gym');
}
