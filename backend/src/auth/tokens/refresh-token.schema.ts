import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

export type RefreshTokenDocument = RefreshToken & Document;

/**
 * Um refresh token emitido. O valor em si nunca é guardado: só o SHA-256.
 *
 * familyId agrupa a cadeia de rotações de um mesmo login. Se um token já
 * rotacionado for reapresentado fora da janela de tolerância, é sinal de que
 * ele vazou: a família inteira é revogada.
 */
@Schema({ timestamps: true })
export class RefreshToken {
  @Prop({ required: true, type: Types.ObjectId, ref: 'User', index: true })
  userId: Types.ObjectId;

  @Prop({ required: true, unique: true })
  tokenHash: string;

  @Prop({ required: true, index: true })
  familyId: string;

  /** Quem pediu o token: 'app' (PWA) hoje; 'mcp:<clientId>' na fase 3. */
  @Prop({ required: true, default: 'app' })
  client: string;

  @Prop({ required: true })
  expiresAt: Date;

  /** Quando foi trocado por um novo em /auth/refresh. */
  @Prop({ type: Date, default: null })
  rotatedAt: Date | null;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  /**
   * Token emitido no lugar deste na troca. Na janela de tolerância, um par
   * novo só sai se esse token nunca foi usado (a resposta se perdeu).
   */
  @Prop({ type: Types.ObjectId, default: null })
  replacedById: Types.ObjectId | null;

  /**
   * Quando a única retentativa permitida na janela foi usada. Marcado de
   * forma atômica: das retentativas simultâneas, só uma passa; as outras
   * recebem 409.
   */
  @Prop({ type: Date, default: null })
  graceRetriedAt: Date | null;

  createdAt: Date;
}

export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);
// O Mongo apaga sozinho os tokens vencidos.
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
