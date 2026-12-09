import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types } from 'mongoose';

export const PROPOSAL_STATUSES = ['pending', 'applying', 'applied', 'kept', 'failed'] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

/** Troca proposta pelo Coach; só vira escrita com o "Trocar" do usuário. */
@Schema({ _id: false })
export class CoachProposal {
  @Prop({ type: String, required: true, enum: ['replace_exercise'] })
  kind: 'replace_exercise';

  @Prop({ required: true })
  workoutId: string;

  @Prop({ required: true })
  exerciseId: string;

  @Prop({ required: true, maxlength: 80 })
  newExercise: string;

  @Prop({ type: String })
  newExerciseId?: string;

  /** "Búlgaro 3×8 por lado" → "Leg press 3×8". */
  @Prop({ required: true })
  before: string;

  @Prop({ required: true })
  after: string;

  @Prop({ type: String, required: true, enum: PROPOSAL_STATUSES, default: 'pending' })
  status: ProposalStatus;
}
export const CoachProposalSchema = SchemaFactory.createForClass(CoachProposal);

/** Histórico da conversa com o Coach, uma conversa contínua por usuário. */
@Schema({ collection: 'coach_messages', timestamps: { createdAt: true, updatedAt: false } })
export class CoachMessage {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ type: String, required: true, enum: ['user', 'assistant'] })
  role: 'user' | 'assistant';

  @Prop({ default: '', maxlength: 8000 })
  content: string;

  /** Rótulos das leituras feitas para responder ("leu seu histórico de 14 dias"). */
  @Prop({ type: [String], default: [] })
  tools: string[];

  @Prop({ type: CoachProposalSchema, default: null })
  proposal?: CoachProposal | null;

  /** Tokens gastos na resposta (soma das rodadas), como o provedor contou. */
  @Prop({ type: Number, default: 0, min: 0 })
  inputTokens?: number;

  @Prop({ type: Number, default: 0, min: 0 })
  outputTokens?: number;

  /** Provedor que respondeu (com fallback pode não ser o principal). */
  @Prop({ type: String })
  provider?: string;

  createdAt?: Date;
}
export const CoachMessageSchema = SchemaFactory.createForClass(CoachMessage);
CoachMessageSchema.index({ userId: 1, createdAt: -1 });

/** Perguntas por usuário por dia de SP (limite diário do app). */
@Schema({ collection: 'coach_usage' })
export class CoachUsage {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  /** YYYY-MM-DD (SP). */
  @Prop({ required: true })
  day: string;

  @Prop({ required: true, default: 0, min: 0 })
  count: number;

  /** Tokens do dia (entrada/saída), para acompanhar a cota do provedor. */
  @Prop({ type: Number, default: 0, min: 0 })
  inputTokens: number;

  @Prop({ type: Number, default: 0, min: 0 })
  outputTokens: number;

  /** Para o TTL: contagens antigas somem depois de 30 dias. */
  @Prop({ type: Date, default: () => new Date() })
  createdAt: Date;
}
export const CoachUsageSchema = SchemaFactory.createForClass(CoachUsage);
CoachUsageSchema.index({ userId: 1, day: 1 }, { unique: true });
CoachUsageSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 3600 });
