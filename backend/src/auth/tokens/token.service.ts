import { Injectable, UnauthorizedException } from '@nestjs/common';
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
 * Se o mesmo refresh token chegar de novo até X ms depois de ser trocado,
 * não é vazamento: é outra aba ou o retry de uma resposta que se perdeu (o
 * caso típico é o cold start do Render, em que o cliente desiste antes de o
 * servidor responder, mas a troca acontece). Nessa janela o servidor emite
 * um par novo da mesma família, em vez de um 409 que deixaria o cliente sem
 * token. Fora dela, o reuso revoga a família.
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
   * Reapresentado até ROTATION_GRACE_MS depois da troca: par novo, mesma família.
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

    const source = current ?? (await this.withinGrace(tokenHash, now));
    if (!source) throw new UnauthorizedException('Sessão expirada. Entre de novo.');

    const subject = await loadSubject(source.userId.toString());
    if (!subject) {
      await this.revokeFamily(source.familyId, now);
      throw new UnauthorizedException('Sessão expirada. Entre de novo.');
    }
    return this.issue(subject, source.familyId, source.client);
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

  /**
   * Token que não pôde ser trocado: devolve o documento se ele foi trocado há
   * menos de ROTATION_GRACE_MS (retry/outra aba); se foi trocado há mais
   * tempo, trata como vazamento e revoga a família.
   */
  private async withinGrace(tokenHash: string, now: Date): Promise<RefreshTokenDocument | null> {
    const existing = await this.refreshTokenModel.findOne({ tokenHash }).exec();
    if (!existing || existing.revokedAt || existing.expiresAt <= now) return null;
    if (existing.rotatedAt && now.getTime() - existing.rotatedAt.getTime() <= ROTATION_GRACE_MS) {
      return existing;
    }
    await this.revokeFamily(existing.familyId, now);
    return null;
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
