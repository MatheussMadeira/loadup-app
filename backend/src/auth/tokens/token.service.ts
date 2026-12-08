import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { Model, Types } from 'mongoose';
import { RefreshToken, RefreshTokenDocument } from './refresh-token.schema';

/**
 * ÚNICO lugar onde tokens são emitidos, validados, rotacionados e revogados.
 *
 * - Access token: JWT HS256 curto (JWT_EXPIRES_IN, padrão 1h), validado pelo
 *   JwtStrategy em cada requisição.
 * - Refresh token: valor opaco aleatório (48 bytes, base64url), guardado só
 *   como SHA-256 na coleção refreshtokens, válido por REFRESH_TOKEN_TTL_DAYS
 *   (padrão 60). Cada uso em /auth/refresh troca o par (rotação).
 *
 * Fase 3 (OAuth do conector MCP): o endpoint /token do OAuth deve chamar
 * issueTokens/rotate daqui, passando `client: 'mcp:<client_id>'`, em vez de
 * reimplementar emissão de token.
 */
export interface TokenPair {
  token: string;
  refreshToken: string;
  /** Segundos de vida do access token. */
  expiresIn: number;
}

export interface TokenSubject {
  id: string;
  email: string;
  name: string;
}

/**
 * Se o mesmo refresh token chegar de novo até X ms depois de ser trocado
 * (duas abas, retry de rede), não é tratado como vazamento: responde 409 e o
 * cliente relê os tokens que a outra chamada já gravou.
 */
const ROTATION_GRACE_MS = 30_000;
const DEFAULT_REFRESH_TTL_DAYS = 60;

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    @InjectModel(RefreshToken.name)
    private readonly refreshTokenModel: Model<RefreshTokenDocument>,
  ) {}

  /** Login/cadastro: abre uma família nova de refresh tokens. */
  async issueTokens(subject: TokenSubject, client = 'app'): Promise<TokenPair> {
    return this.issue(subject, randomUUID(), client);
  }

  /**
   * Troca um refresh token válido por um par novo.
   * 401: inexistente, vencido, revogado ou reuso fora da tolerância.
   * 409: já trocado há menos de ROTATION_GRACE_MS (corrida entre abas).
   */
  async rotate(
    refreshToken: string,
    loadSubject: (userId: string) => Promise<TokenSubject | null>,
  ): Promise<TokenPair> {
    const now = new Date();
    const tokenHash = this.hash(refreshToken);

    // Marca como rotacionado de forma atômica: das chamadas simultâneas com o
    // mesmo token, só uma passa daqui.
    const current = await this.refreshTokenModel
      .findOneAndUpdate(
        { tokenHash, rotatedAt: null, revokedAt: null, expiresAt: { $gt: now } },
        { $set: { rotatedAt: now } },
        { new: true },
      )
      .exec();

    if (!current) {
      await this.handleUnusableToken(tokenHash, now);
      throw new UnauthorizedException('Sessão expirada. Entre de novo.');
    }

    const subject = await loadSubject(current.userId.toString());
    if (!subject) {
      await this.revokeFamily(current.familyId, now);
      throw new UnauthorizedException('Sessão expirada. Entre de novo.');
    }
    return this.issue(subject, current.familyId, current.client);
  }

  /** Logout: revoga a família do token. Token desconhecido é ignorado. */
  async revoke(refreshToken: string): Promise<void> {
    const doc = await this.refreshTokenModel.findOne({ tokenHash: this.hash(refreshToken) }).exec();
    if (doc) await this.revokeFamily(doc.familyId, new Date());
  }

  private async issue(subject: TokenSubject, familyId: string, client: string): Promise<TokenPair> {
    const token = this.jwtService.sign({ sub: subject.id, email: subject.email, name: subject.name });
    const { exp, iat } = this.jwtService.decode(token) as { exp: number; iat: number };

    const refreshToken = randomBytes(48).toString('base64url');
    const ttlDays = Number(this.config.get('REFRESH_TOKEN_TTL_DAYS')) || DEFAULT_REFRESH_TTL_DAYS;
    await this.refreshTokenModel.create({
      userId: new Types.ObjectId(subject.id),
      tokenHash: this.hash(refreshToken),
      familyId,
      client,
      expiresAt: new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000),
    });

    return { token, refreshToken, expiresIn: exp - iat };
  }

  private async handleUnusableToken(tokenHash: string, now: Date) {
    const existing = await this.refreshTokenModel.findOne({ tokenHash }).exec();
    if (!existing || existing.revokedAt || existing.expiresAt <= now) return;
    if (existing.rotatedAt && now.getTime() - existing.rotatedAt.getTime() <= ROTATION_GRACE_MS) {
      throw new ConflictException('Sessão já renovada por outra requisição.');
    }
    // Token já trocado sendo reapresentado: trata como vazamento.
    await this.revokeFamily(existing.familyId, now);
  }

  /**
   * Revoga a família e antecipa o expiresAt para agora: o índice TTL apaga os
   * documentos na próxima passada do Mongo (~60 s). Token apagado e token
   * revogado dão o mesmo resultado em rotate() (401), então não há motivo
   * para guardar. Já os rotacionados e ainda válidos ficam até vencer: são
   * eles que permitem detectar o reuso de um token vazado.
   */
  private async revokeFamily(familyId: string, now: Date) {
    await this.refreshTokenModel
      .updateMany({ familyId, revokedAt: null }, { $set: { revokedAt: now, expiresAt: now } })
      .exec();
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
}
