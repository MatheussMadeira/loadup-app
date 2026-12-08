import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type NotificationDocument = Notification & Document;
export type NotificationType = 'friend_request' | 'friend_accepted' | 'rep_range';

@Schema({ timestamps: true })
export class Notification {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({
    required: true,
    enum: ['friend_request', 'friend_accepted', 'rep_range'],
  })
  type: NotificationType;

  /** Só nas de amizade. */
  @Prop({ type: Types.ObjectId, ref: 'User' })
  fromUserId?: Types.ObjectId;

  @Prop()
  fromUserName?: string;

  /**
   * rep_range: alerta de faixa de repetição da conclusão do treino. Gravado
   * como notificação para não se perder quando a conclusão sai da fila
   * offline depois (aí ninguém está na tela para ver o alerta).
   */
  @Prop({
    type: {
      alertType: { type: String, enum: ['exceeded', 'below_min'] },
      exerciseName: String,
      repsMin: Number,
      repsMax: Number,
      sessionId: { type: Types.ObjectId, ref: 'TrainingSession' },
    },
    _id: false,
    default: undefined,
  })
  repRange?: {
    alertType: 'exceeded' | 'below_min';
    exerciseName: string;
    repsMin: number;
    repsMax: number;
    sessionId: Types.ObjectId;
  };

  @Prop({ type: Types.ObjectId, ref: 'Friendship' })
  friendshipId?: Types.ObjectId;

  @Prop({ default: false })
  read: boolean;

  createdAt: Date;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ userId: 1, read: 1 });
