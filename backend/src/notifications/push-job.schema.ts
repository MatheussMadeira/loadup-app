import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type PushJobDocument = PushJob & Document;

/**
 * Push de fim de descanso agendado (I12). Persistido para sobreviver a deploy,
 * restart e a mais de uma instância: o setTimeout em memória é só o caminho
 * rápido, a varredura periódica pega o que ele perdeu.
 *
 * No máximo um por dispositivo (endpoint único): agendar de novo substitui.
 */
@Schema({ collection: 'push_jobs', timestamps: true })
export class PushJob {
  @Prop({ required: true, unique: true })
  endpoint: string;

  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  p256dh: string;

  @Prop({ required: true })
  auth: string;

  /** Quando o push deve sair. O TTL apaga o documento um dia depois. */
  @Prop({ required: true, expires: 60 * 60 * 24 })
  fireAt: Date;

  /** Reivindicado para envio (por esta ou outra instância). */
  @Prop({ required: true, default: false })
  sent: boolean;
}

export const PushJobSchema = SchemaFactory.createForClass(PushJob);
PushJobSchema.index({ sent: 1, fireAt: 1 });
