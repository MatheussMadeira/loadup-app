import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';

/**
 * Cliente OAuth registrado pelo registro dinâmico (RFC 7591), por exemplo o
 * conector do claude.ai. Cliente público: sem segredo, com PKCE obrigatório.
 */
@Schema({ collection: 'oauth_clients', timestamps: true })
export class OAuthClient {
  @Prop({ required: true, unique: true })
  clientId: string;

  @Prop({ trim: true, maxlength: 100, default: 'Cliente MCP' })
  clientName: string;

  @Prop({ type: [String], required: true })
  redirectUris: string[];

  createdAt: Date;
}
export type OAuthClientDocument = OAuthClient & Document;
export const OAuthClientSchema = SchemaFactory.createForClass(OAuthClient);

/** Código de autorização: uso único, 5 minutos. Guardado só como SHA-256. */
@Schema({ collection: 'oauth_codes', timestamps: true })
export class OAuthCode {
  @Prop({ required: true, unique: true })
  codeHash: string;

  @Prop({ required: true })
  clientId: string;

  @Prop({ required: true, type: Types.ObjectId, ref: 'User' })
  userId: Types.ObjectId;

  @Prop({ required: true })
  redirectUri: string;

  @Prop({ required: true })
  codeChallenge: string;

  @Prop({ default: '' })
  scope: string;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  usedAt: Date | null;
}
export type OAuthCodeDocument = OAuthCode & Document;
export const OAuthCodeSchema = SchemaFactory.createForClass(OAuthCode);
OAuthCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
