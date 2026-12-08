import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const THEME_PREFERENCES = ['dark', 'light', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];

export type UserDocument = User & Document;

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true })
  name: string;

  @Prop({ required: true, unique: true, lowercase: true, trim: true })
  email: string;

  /** Nunca sai do banco por padrão: só o login pede `.select('+passwordHash')`. */
  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ default: 'America/Sao_Paulo' })
  timezone: string;

  @Prop({ default: false })
  isPublic: boolean;

  /** Aparência do app (fase R). Só o próprio usuário vê: fora de PUBLIC_USER_FIELDS. */
  @Prop({ type: String, enum: THEME_PREFERENCES, default: 'dark' })
  themePreference: ThemePreference;

  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);

// Segunda barreira: mesmo um documento carregado com +passwordHash (ou recém
// criado com .save()) não leva o hash ao ser serializado. O TransformInterceptor
// usa toObject(), então os dois transforms são necessários.
const hidePasswordHash = (_doc: unknown, ret: Record<string, unknown>) => {
  delete ret.passwordHash;
  return ret;
};
UserSchema.set('toObject', { transform: hidePasswordHash });
UserSchema.set('toJSON', { transform: hidePasswordHash });
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index({ name: 'text' });
